export async function readAtlasResponse(response) {
  if(!response.ok)throw new Error(response.status===503?'뉴스 데이터를 준비 중입니다. 잠시 후 다시 시도해 주세요.':'뉴스 데이터를 불러오지 못했습니다.');
  const type=response.headers.get('content-type')||'';
  if(!/\bapplication\/(?:[\w.-]+\+)?json\b/i.test(type)) {
    throw new Error('뉴스 API 대신 웹페이지가 반환되었습니다. Node 서버의 API 프록시 연결 설정을 확인해 주세요.');
  }
  let data;
  try {data=await response.json()}
  catch {throw new Error('뉴스 데이터 응답을 읽을 수 없습니다. 서버의 JSON 응답을 확인해 주세요.')}
  if(!data||!Array.isArray(data.articles)||!data.taxonomy||!Array.isArray(data.files))throw new Error('뉴스 데이터 형식을 확인해 주세요.');
  return data;
}
