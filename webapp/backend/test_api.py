import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import APP_ROOT, create_app
from backend import storage

class TestEmbedding:
    def __call__(self,input):
        return [[1.0, float('OLED' in text), float('TADF' in text)] for text in input]
    @staticmethod
    def name():return 'test-embedding'
    def get_config(self):return {}
    def embed_query(self,input):return self(input)

class ApiTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.data=json.loads((APP_ROOT/'src/generated/atlas.json').read_text(encoding='utf-8'))
        self.data['articles']=self.data['articles'][:3]
        self.manifest=storage.publish(self.data,self.root,TestEmbedding())
        self.client=TestClient(create_app(self.root))
        self.addCleanup(self.client.close)

    def test_sqlite_contract_analytics_and_replacement(self):
        result=self.client.get('/api/news-explorer/atlas')
        self.assertEqual(result.status_code,200)
        self.assertEqual(result.headers['X-Dataset-Version'],self.manifest['version'])
        self.assertEqual(len(result.json()['articles']),3)
        report=self.client.get('/api/news-explorer/analytics').json()
        self.assertEqual(sum(row['articles'] for row in report['monthly']),3)
        self.data['articles']=self.data['articles'][:1]
        self.data['articles'][0]['title']='Edited article'
        new=storage.publish(self.data,self.root,TestEmbedding())
        result=self.client.get('/api/news-explorer/atlas')
        self.assertNotEqual(new['version'],self.manifest['version'])
        self.assertEqual(len(result.json()['articles']),1)
        self.assertEqual(result.json()['articles'][0]['title'],'Edited article')
        self.assertEqual(self.client.get('/api/missing').status_code,404)

    def test_failed_publish_keeps_previous_snapshot(self):
        class Broken(TestEmbedding):
            def __call__(self,input):raise RuntimeError('Embedding unavailable')
        with self.assertRaises(Exception):storage.publish(self.data,self.root,Broken())
        self.assertEqual(self.client.get('/api/news-explorer/health').json()['version'],self.manifest['version'])

    def test_chroma_search_and_unavailable_store(self):
        with patch('backend.storage.DefaultEmbeddingFunction',return_value=TestEmbedding()):
            response=self.client.get('/api/news-explorer/search',params={'q':'OLED','limit':2})
            self.assertEqual(response.status_code,200)
            self.assertEqual(len(response.json()['results']),2)
            self.assertTrue(all(r['article']['id'] in {a['id'] for a in self.data['articles']} for r in response.json()['results']))
        (self.root/'current.json').unlink()
        with self.assertLogs('backend.main',level='ERROR'):
            self.assertEqual(self.client.get('/api/news-explorer/atlas').status_code,503)

if __name__=='__main__':unittest.main()
