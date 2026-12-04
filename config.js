// =====================================================================
// 크롤링 설정 파일 (비밀값 없음 - git 에 올려도 되는 파일)
//
// ※ 크롤러 코드가 두 가지 이름 규칙으로 값을 읽고 있어서 둘 다 적어 둔다.
//   - crawler/dcinsideCrawlerSimple.js (스케줄러가 사용) : 대문자 이름 (USER_AGENT, TIMEOUT ...)
//   - crawler/index.js (/crawler 라우터)                 : 소문자 이름 (userAgent, timeout)
//   값을 바꿀 때는 같은 의미의 두 항목을 함께 바꾼다.
// =====================================================================

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
const TIMEOUT = 15000; // 요청 타임아웃 (ms)

const CRAWLER_CONFIG = {
  // 갤러리 설정
  GALLERY_ID: 'dcbest', // 실시간베스트 갤러리 (운영 서버에서 쓰던 값)

  // 크롤링 설정
  MAX_PAGES: 1, // 크롤링할 최대 페이지 수
  DELAY: 1000, // 요청 간격 (ms)
  TIMEOUT: TIMEOUT,
  MAX_RETRIES: 3,

  // 시간 필터 설정
  TIME_WINDOW: 10, // 분 단위 (최근 10분)
  USE_TIME_FILTER: false, // 시간 필터 사용 여부

  // 중복 체크 설정
  CHECK_DUPLICATE: true,

  // User Agent
  USER_AGENT: USER_AGENT,

  // crawler/index.js 에서 읽는 소문자 이름 (위 값과 같다)
  userAgent: USER_AGENT,
  timeout: TIMEOUT,
};

module.exports = CRAWLER_CONFIG;
