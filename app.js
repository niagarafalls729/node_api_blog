//test
const express = require("express");
const path = require("path");
const axios = require("axios");
const fs = require("fs");
const app = express();
const cron = require("node-cron");

// 미들웨어 사용
app.use(express.json({ limit: "50mb" })); // json 데이터 파서
app.use(express.urlencoded({ extended: false, limit: "50mb" })); // 내부 url 파서 사용
app.use(express.static(path.join(__dirname, "public"))); // 정적 파일 위치 설정
// ※ 예전에 있던 bodyParser.json() 은 위의 express.json() 과 같은 일을 해서 지웠다.
//   (body-parser 는 package.json 에 없는 패키지라 express 내부 버전에 기대고 있었음)

// Express 5 부터는 본문(body)이 없는 요청이면 req.body 가 {} 가 아니라 undefined 가 된다.
// 기존 코드(req.body.index 등)가 오류 나지 않도록 Express 4 때처럼 빈 객체로 맞춰 둔다.
app.use((req, _res, next) => {
  if (req.body === undefined) {
    req.body = {};
  }
  next();
});
app.set("trust proxy", true);

const {
  main,
  saveUser,
  loginUser,
  guestBookCreate,
  guestBookDelete,
  guestBookList,
  guestBookCount,
  guestBookReplyList,
  guestBookReplyCreate,
  visitLog,
  visitCnt,
  oneDaySql,
  guestBookDetail,
  updatePassword,
  updateEmail,
} = require("./sqlExecute/index");

const { getDCBestPosts, getDCBestPostDetail } = require("./controller/dcbest");
const { baseDbConnection } = require("./dbConnection/baseDbConnection");
const keys = require("./apiKey/keys");
const CRAWLER_CONFIG = require("./config");
const { crawlerDB } = require("./crawler/database");

const { upload } = require("./multer/index");
const {
  router: crawlerRouter,
  setupScheduledCrawling,
} = require("./crawler/index");
const { allowLocalRequestOnly } = require("./middleware/allowLocalRequestOnly");

const cors = require("cors");

app.use(cors());
app.use((_req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "*");

  next();
});

// 크롤링 라우터 추가
// ※ 크롤러 관리용 API 는 서버 내부(cron)에서만 호출하므로 외부 요청은 막는다.
//   (외부에 열려 있으면 누구나 데이터 삭제, 임의 URL 요청 등을 할 수 있음)
app.use("/crawler", allowLocalRequestOnly, crawlerRouter);

// PM2 클러스터 모드 사용 시, 0번 인스턴스에서만 스케줄러 실행
const isMasterInstance = process.env.NODE_APP_INSTANCE === '0' || typeof process.env.NODE_APP_INSTANCE === 'undefined';

if (isMasterInstance) {
  cron.schedule("0 9 * * *", async () => {
    console.log("매일 오전 9시에 실행되는 작업");
    try {
      const connection = await baseDbConnection(); // 데이터베이스 연결
      await oneDaySql(connection); // 쿼리 실행
      await connection.close(); // 연결 종료
    } catch (err) {
      console.error("작업 실패:", err);
    }
  });

  // 매일 10분마다 디시인사이드 크롤링 실행
  cron.schedule("*/10 * * * *", async () => {
    console.log("매일 10분마다 디시인사이드 크롤링 실행");  
    try {
      // 실시간베스트 크롤링 (1페이지)
      const axios = require("axios");
      const response = await axios.post(
        "http://localhost:4000/crawler/dcinside/best",
        {
          galleryId: CRAWLER_CONFIG.GALLERY_ID,
          maxPages: CRAWLER_CONFIG.MAX_PAGES,
        }
      );
      console.log("크롤링 완료:", response.data);
    } catch (err) {
      console.error("크롤링 실패:", err);
    }
  });
}

// 매일 오전 9시 30분(Asia/Seoul) 기준으로 오래된 크롤링 데이터 삭제 (60일 이상)
const cleanupLogDir = path.join(__dirname, "log");
const cleanupLogPath = path.join(cleanupLogDir, "crawler_cleanup.log");

const appendCleanupLog = (message) => {
  const timestamp = new Date().toISOString();
  try {
    if (!fs.existsSync(cleanupLogDir)) {
      fs.mkdirSync(cleanupLogDir, { recursive: true });
    }
    fs.appendFileSync(cleanupLogPath, `[${timestamp}] ${message}\n`);
  } catch (logErr) {
    console.error("오래된 데이터 정리 로그 작성 실패:", logErr);
  }
};

if (isMasterInstance) {
  cron.schedule(
    "50 9 * * *",
    async () => { 
      console.log("오래된 크롤링 데이터 삭제 작업 시작");
      appendCleanupLog("정리 작업 시작");
      try {
        const result = await crawlerDB.cleanupOldCrawlerData(60); // 60일 이상 된 데이터 삭제
        console.log("크롤링 데이터 삭제 완료:", result);
        appendCleanupLog(`정리 완료: ${JSON.stringify(result)}`);
      } catch (err) {
        console.error("크롤링 데이터 삭제 실패:", err);
        appendCleanupLog(`정리 실패: ${err?.message || err}`);
      }
    },
    { timezone: "Asia/Seoul" }
  );
}

app.get("/main", async (req, res) => {
  try {
    // 디비 연결!
    console.log("디비연결 시도");
    const connection = await baseDbConnection();
    const response = await main(connection);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

app.post("/saveUser", async (req, res) => {
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await saveUser(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

app.post("/login", async (req, res) => {
  console.log("login");
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await loginUser(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});
////////////////////////////////////////////////////////////////////////////
/* 실시간베스트 */
/////////////////////////////////////////////////////////////////////////////

app.get("/dcbest", getDCBestPosts);

app.get("/dcbest/:postId", getDCBestPostDetail);

/* 방명록 */
/////////////////////////////////////////////////////////////////////////////

app.get("/guestBook", async (req, res) => {
  const index = req.query.index;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  console.log("guestBook:", index, page, limit);
  try {
    // 디비 연결!
    const connection = await baseDbConnection();

    // 페이지네이션된 데이터와 총 개수를 동시에 조회
    const [response, total] = await Promise.all([
      guestBookList(connection, { index, page, limit }),
      guestBookCount(connection),
    ]);

    res.send({
      data: response,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

// 단일 게시글 조회 API 추가
app.get("/guestBook/detail/:index", async (req, res) => {
  const index = req.params.index;
  console.log("guestBook/detail:", index);
  try {
    const connection = await baseDbConnection();
    const response = await guestBookDetail(connection, { index });
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

// studyHistoryback 단일 게시글 조회 API 추가
app.get("/studyHistoryback/detail/:index", async (req, res) => {
  const index = req.params.index;
  console.log("studyHistoryback/detail:", index);
  try {
    const connection = await baseDbConnection();
    const response = await guestBookDetail(connection, { index });
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

app.get("/studyHistoryback", async (req, res) => {
  const index = req.query.index;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  console.log("studyHistoryback:", index, page, limit);
  try {
    // 디비 연결!
    const connection = await baseDbConnection();

    // 페이지네이션된 데이터와 총 개수를 동시에 조회
    const [response, total] = await Promise.all([
      guestBookList(connection, { index, page, limit }),
      guestBookCount(connection),
    ]);

    res.send({
      data: response,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

// POST 요청을 받아 이미지를 BLOB 열에 저장
app.post("/guestBook/create/:dynamicPath", async (req, res) => {
  console.log("/guestBook/create");
  const dynamicPath = req.params.dynamicPath;
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await guestBookCreate(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});
app.post("/guestBook/delete/:dynamicPath", async (req, res) => {
  console.log("dddd");
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await guestBookDelete(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});
app.get("/guestBook/reply", async (req, res) => {
  const index = req.query.index;
  console.log("guestBook/reply:", index);
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await guestBookReplyList(connection, { index });
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

// POST 요청을 받아 이미지를 BLOB 열에 저장
app.post("/guestBook/reply", async (req, res) => {
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await guestBookReplyCreate(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

////////////////////////////////////////////////////////////////////////////
/* 에디터 이미지 처리 */
/////////////////////////////////////////////////////////////////////////////
app.post("/img", (req, res) => {
  upload.single("img")(req, res, (err) => {
    // 이미지 형식이 아니거나 10MB 를 넘으면 multer 가 에러를 넘겨준다. (multer/index.js 참고)
    if (err) {
      console.error("이미지 업로드 실패:", err.message);
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: "업로드할 이미지가 없습니다." });
    }

    // 해당 라우터가 정상적으로 작동하면 public/uploads에 이미지가 업로드된다.
    // 업로드된 이미지의 URL 경로를 프론트엔드로 반환한다.
    //  - HTTPS 적용 후에는 프론트 Nginx 가 https://도메인/backend/ 를 이 서버(4000)로 넘겨준다.
    //  - 다른 주소를 쓰려면 PUBLIC_BASE_URL 환경변수로 바꾼다. (로컬 개발: http://localhost:4000)
    const PUBLIC_BASE_URL = process.env.PUBLIC_BASE_URL || "https://jisu-dev.duckdns.org/backend";
    const IMG_URL = `${PUBLIC_BASE_URL}/uploads/${req.file.filename}`;
    res.json({ url: IMG_URL });
  });
});
////////////////////////////////////////////////////////////////////////////
/* 에디터 이미지 처리 */
/////////////////////////////////////////////////////////////////////////////
/**
 * 방문자의 실제 IP 를 구한다. (날씨 지역 찾기용)
 *
 * HTTPS 적용 후에는 방문자 → 프론트 Nginx → 이 서버 순서로 요청이 오기 때문에
 * req.socket.remoteAddress 는 방문자가 아니라 "프론트 서버" IP 가 된다.
 *  1) X-Real-IP : 프론트 Nginx 가 직접 넣어 주는 값 (방문자가 조작할 수 없다) → 가장 먼저 쓴다
 *  2) X-Forwarded-For : "가짜값, 진짜값" 처럼 여러 개가 올 수 있다.
 *     방문자가 앞쪽을 마음대로 넣을 수 있으므로, Nginx 가 마지막에 붙인 맨 뒤 값을 쓴다.
 *  3) 둘 다 없으면 직접 접속한 주소
 */
function getVisitorIp(req) {
  const realIp = req.headers["x-real-ip"];
  if (realIp) return String(realIp).trim();

  const forwardedFor = req.headers["x-forwarded-for"];
  if (forwardedFor) {
    const ipList = String(forwardedFor).split(",").map((value) => value.trim());
    return ipList[ipList.length - 1];
  }

  return req.socket.remoteAddress || null;
}

app.post("/weather", async (req, res) => {
  console.log("weather");
  // ※ 예전에는 프론트가 보낸 key 값(NEXT_PUBLIC_WEATHER)이 있는지만 확인했는데,
  //   값 자체는 검사하지 않아 보호 효과가 없었고 키만 브라우저에 노출됐다. → 확인 제거
  //   (실제 날씨 API 키는 서버의 apiKey/keys.js 에서만 사용한다)
  try {
    // (req.connection 은 Node.js 에서 지원 중단 예정이라 req.socket 을 쓴다)
    let ip = getVisitorIp(req);

    // 실제 IP 주소 가져오기 (프록시나 로컬에서 실행할 때 도움이 됩니다)
    // 로컬 호스트 처리: 필요 시 하드코딩된 IP 사용
    if (ip === "::1" || ip === "127.0.0.1") {
      ip = "210.89.164.90"; // 테스트를 위한 공용 IP
    }

    //ip로 주소 가져오기
    const responseIP = await axios.get(`http://ip-api.com/json/${ip}`);
    const data = responseIP.data;

    //가져온 위경도로 날씨 조회
    // ※ API 키는 로그에 찍지 않는다.
    const apikey = keys.weatherKey;
    const lang = "kr";
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${data.lat}&lon=${data.lon}&lang=${lang}&appid=${apikey}`;
    const responseWeather = await axios.get(url);

    //방문자 체크용 DB
    // 디비 연결!
    const insertV = { ip: ip, city: data.city };
    const connection = await baseDbConnection();
    const responseDB = await visitLog(connection, insertV);
    await connection.close();

    res.json({
      city: data.city,
      weather: responseWeather.data.weather,
      rtn: responseDB,
    });

    // res.send(`접속한 IP: ${ip}`);
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});
app.post("/visitCnt", async (req, res) => {
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await visitCnt(connection);
    await connection.close();
    res.send(response[0]);
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

////////////////////////////////////////////////////////////////////////////
/* 사용자 정보 수정 */
/////////////////////////////////////////////////////////////////////////////
app.post("/updatePassword", async (req, res) => {
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await updatePassword(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

app.post("/updateEmail", async (req, res) => {
  try {
    // 디비 연결!
    const connection = await baseDbConnection();
    const response = await updateEmail(connection, req);
    res.send(response);
    await connection.close();
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error");
  }
});

app.listen(4000, () => {
  console.log("서버가 실행되었습니다.");

  // 크롤링 스케줄러 시작 (0번 인스턴스에서만)
  if (isMasterInstance) {
    setupScheduledCrawling();
    console.log("크롤링 스케줄러가 시작되었습니다.");
  }
});
