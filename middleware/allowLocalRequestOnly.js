// =====================================================================
// 서버 내부(localhost)에서 온 요청만 통과시키는 미들웨어
//
// 사용처: 크롤러 관리용 API (/crawler/*)
//  - 이 API 들은 서버의 cron 이 http://localhost:4000 으로 호출할 때만 쓰인다.
//  - 외부에 열려 있으면 누구나 크롤링 실행, 데이터 삭제(cleanup),
//    임의 URL 요청(/crawler/crawl) 을 할 수 있어서 막는다.
//
// 확인 방법
//  1) 실제 접속 주소(req.socket.remoteAddress)가 127.0.0.1 / ::1 인지 확인한다.
//     ※ req.ip 는 app.set("trust proxy", true) 때문에
//       X-Forwarded-For 헤더로 얼마든지 조작할 수 있어서 쓰지 않는다.
//  2) nginx 같은 프록시를 거친 요청은 접속 주소가 127.0.0.1 로 보이므로,
//     프록시가 붙이는 헤더(X-Forwarded-For, X-Real-IP, Forwarded)가 있으면 외부 요청으로 본다.
// =====================================================================

// 서버 자기 자신을 뜻하는 주소들 (IPv4, IPv6, IPv4 를 IPv6 로 표현한 것)
const LOCAL_ADDRESSES = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];

// 프록시를 거쳤다는 표시가 되는 헤더들
const PROXY_HEADERS = ["x-forwarded-for", "x-real-ip", "forwarded"];

function allowLocalRequestOnly(req, res, next) {
  const remoteAddress = req.socket.remoteAddress;

  const isLocalAddress = LOCAL_ADDRESSES.includes(remoteAddress);
  const hasProxyHeader = PROXY_HEADERS.some(
    (headerName) => req.headers[headerName] !== undefined
  );

  if (isLocalAddress && !hasProxyHeader) {
    next();
    return;
  }

  console.warn(
    `[접근 차단] ${req.method} ${req.originalUrl} - 접속 주소: ${remoteAddress}`
  );
  res.status(403).json({ error: "허용되지 않은 접근입니다." });
}

module.exports = {
  allowLocalRequestOnly,
};
