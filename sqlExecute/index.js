const {
  mainSqlQuery,
  saveUserSqlQuery,
  loginUserSqlQuery,
  verifyPasswordSqlQuery,
  updatePasswordSqlQuery,
  updateEmailSqlQuery,
  guestBookListSqlQuery,
  guestBookCountSqlQuery,
  guestBookDetailSqlQuery,
  guestBookOwnerSqlQuery,
  guestBookInsertSqlQuery,
  guestBookUpdateSqlQuery,
  guestBookDeleteSqlQuery,
  guestBookReplyListSqlQuery,
  guestBookReplyInsertSqlQuery,
  visitLogSqlQuery,
  visitCntSqlQuery,
  oneDaySqlQuery,
} = require("../sqlQuery/index");
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc"); // UTC 플러그인
const timezone = require("dayjs/plugin/timezone"); // 타임존 플러그인

dayjs.extend(utc);
dayjs.extend(timezone);

const oracledb = require("oracledb");

function convertToKoreanTime(utcTime) {
  const koreanTime = dayjs.utc(utcTime).tz("Asia/Seoul");
  return koreanTime.format("YYYY-MM-DD HH:mm");
}

// 요청 값(req.body 등)을 SQL 바인드 값으로 쓰기 좋게 문자열로 바꾼다.
// - 값이 없으면(undefined / null) 빈 문자열 → 오라클에서는 NULL 로 처리된다.
// - 숫자나 객체가 넘어와도 바인드 오류가 나지 않도록 항상 문자열로 맞춘다.
const toText = (value) => {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value);
};

const fs = require("fs").promises;
const path = require("path");
const logDir = path.join(__dirname, "..", "log");
const logFilePath = path.join(logDir, "cron.log");

// 로그 디렉토리 존재 여부 확인 및 생성
const ensureLogDirectory = async () => {
  try {
    await fs.access(logDir); // 디렉토리 접근 권한 확인
  } catch (err) {
    if (err.code === "ENOENT") {
      // 디렉토리가 존재하지 않으면 생성
      await fs.mkdir(logDir);
    } else {
      throw err; // 다른 오류는 다시 던짐
    }
  }
};

// 로그 작성 함수 (async/await와 fs.promises 사용)
const writeLog = async (message) => {
  const timestamp = new Date().toISOString();
  const logMessage = `${timestamp} - ${message}\n`;
  try {
    await fs.appendFile(logFilePath, logMessage);
    console.log("로그 작성 완료:", logMessage);
  } catch (err) {
    console.error("로그 파일 작성 중 오류 발생:", err);
  }
};
const oneDaySql = (connection) => {
  console.log("oneDaySql");
  ensureLogDirectory();
  return new Promise((resolve, reject) => {
    connection.execute(oneDaySqlQuery, async (err, result) => {
      if (err) {
        console.error("작업 실패:", err);
        await writeLog(`작업 실패: ${err.message}`);
        reject(err);
        return;
      }
      // 작업 성공 처리
      console.log("작업 성공:", result);
      await writeLog("작업 성공");
      resolve(result);
    });
  });
};

const main = (connection) => {
  return new Promise((resolve, reject) => {
    // console.log("main",JSON.stringify(mainSqlQuery))
    connection.execute(mainSqlQuery, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err); // 에러 발생 시 reject를 호출하여 프로미스를 거부합니다.
        return;
      }
      const rows = result.rows;
      const jsonData = rows.map((row) => {
        const employmentFrom = dayjs(new Date(row[1])).format("YYYY-MM-DD");
        const employmentTo = row[2]
          ? dayjs(new Date(row[2])).format("YYYY-MM-DD")
          : "재직중";

        // 1. project_from_to 열에 대한 날짜 데이터를 JavaScript Date 객체로 변환
        const projectFrom = dayjs(new Date(row[4])).format("YYYY-MM-DD");
        const projectTo = row[5]
          ? dayjs(new Date(row[5])).format("YYYY-MM-DD")
          : "진행중";

        // 4. JSON 객체에 저장
        return {
          company: row[0],
          company_from_to: employmentFrom + "~" + employmentTo,
          project: row[3],
          project_from_to: projectFrom + "~" + projectTo,
          desc: row[6],
          stack: row[7],
          work: row[8],
          link: row[9],
        };
      });
      resolve(jsonData); // 성공 시 resolve를 호출하여 프로미스를 해결합니다.
    });
  });
};

const saveUser = (connection, req) => {
  const data = req.body; // JSON 데이터는 req.body에 저장됩니다.
  // ※ 비밀번호가 로그에 남지 않도록 SQL 이나 입력값을 console.log 로 찍지 않는다.
  const binds = {
    id: toText(data.id),
    pw: toText(data.pw),
    email: toText(data.email),
  };
  return new Promise((resolve, reject) => {
    connection.execute(saveUserSqlQuery, binds, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err);
        return;
      }
      // 변경 내용을 모두 반영하고 커밋 수행
      connection.commit((commitErr) => {
        if (commitErr) {
          console.error("Commit error:", commitErr.message);
          reject(commitErr);
          return;
        }

        const jsonData = { code: "0000", message: "회원가입 성공" };
        resolve(jsonData);
      });
    });
  });
};
const loginUser = (connection, req) => {
  return new Promise((resolve, reject) => {
    const data = req.body; // JSON 데이터는 req.body에 저장됩니다.
    const binds = {
      id: toText(data.id),
      pw: toText(data.pw),
    };
    connection.execute(loginUserSqlQuery, binds, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err); // 에러 발생 시 reject를 호출하여 프로미스를 거부합니다.
        return;
      }
      // 조회 컬럼 순서: id, email (loginUserSqlQuery 참고)
      const rows = result.rows;
      const jsonData = rows.map((row) => {
        return {
          id: row[0],
          email: row[1],
          code: "0000",
          message: "로그인 성공",
          status: true,
        };
      });
      resolve(jsonData); // 성공 시 resolve를 호출하여 프로미스를 해결합니다.
    });
  });
};
const guestBookList = (connection, { index, page = 1, limit = 10 }) => {
  return new Promise((resolve, reject) => {
    // index 가 있으면 그 글 하나만 조회한다.
    const hasIndex = index !== undefined && index !== null;

    const binds = {
      minRow: (page - 1) * limit,
      maxRow: page * limit,
    };
    if (hasIndex) {
      binds.idx = toText(index);
    }

    connection.execute(
      guestBookListSqlQuery(hasIndex),
      binds,
      (err, result) => {
        if (err) {
          console.error("2:", err.message);
          reject(err); // 에러 발생 시 reject를 호출하여 프로미스를 거부합니다.
          return;
        }
        const rows = result.rows;
        // console.log("rows",rows)
        // ※ 글 비밀번호(password)는 화면으로 내려보내지 않는다.
        const jsonData = rows.map((row, idx) => {
          return {
            title: row[0],           // g.title
            creation_timestamp: convertToKoreanTime(row[1]), // g.creation_timestamp
            id: row[2],              // g.id
            contents: row[3],        // g.contents
            index: row[4],           // g.idx
            member_create: row[5],   // g.member_create
            replyCount: row[6] || 0, // reply_count
          };
        });
        // console.log("jsonData",jsonData)
        resolve(jsonData); // 성공 시 resolve를 호출하여 프로미스를 해결합니다.
      }
    );
  });
};

const guestBookCount = (connection) => {
  return new Promise((resolve, reject) => {
    connection.execute(guestBookCountSqlQuery(), (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err);
        return;
      }
      const total = result.rows[0][0];
      resolve(total);
    });
  });
};

// 단일 게시글 조회 함수 추가
const guestBookDetail = (connection, { index }) => {
  return new Promise((resolve, reject) => {
    console.log("guestBookDetail 호출:", index);
    connection.execute(
      guestBookDetailSqlQuery,
      { idx: toText(index) },
      (err, result) => {
        if (err) {
          console.error("guestBookDetail 에러:", err.message);
          reject(err);
          return;
        }
        const rows = result.rows;

        if (rows.length === 0) {
          resolve(null);
          return;
        }

        // 조회 컬럼 순서: title, creation_timestamp, id, contents, idx, member_create
        // ※ 글 비밀번호(password)는 화면으로 내려보내지 않는다.
        const row = rows[0];
        const jsonData = {
          title: row[0],
          creation_timestamp: convertToKoreanTime(row[1]),
          id: row[2],
          contents: row[3],
          index: row[4],
          member_create: row[5],
        };
        resolve(jsonData);
      }
    );
  });
};

// =====================================================================
// 본인 확인(비밀번호 확인) 공통 함수
// - 클라이언트가 보낸 판단 결과를 믿지 않고, 항상 DB 에 저장된 값과 서버에서 비교한다.
// - 여러 쿼리를 순서대로 실행해야 해서 async/await 로 작성했다.
//   (oracledb 는 콜백을 넘기지 않으면 Promise 를 돌려준다)
// =====================================================================

// 회원 아이디/비밀번호가 맞는지 확인한다. (맞으면 true)
const isUserPasswordCorrect = async (connection, id, pw) => {
  if (!id || !pw) {
    return false;
  }
  const result = await connection.execute(verifyPasswordSqlQuery, { id, pw });
  const count = result.rows[0][0];
  return count > 0;
};

// 방명록 글을 수정/삭제할 수 있는지 확인한다.
// - 회원 글(member_create = 'Y')   : 글쓴이 계정의 비밀번호와 비교
// - 비회원 글(member_create = 'N') : 글 쓸 때 입력한 비밀번호와 비교
// 반환값: { ok: true }  또는  { ok: false, message: "실패 이유" }
const checkGuestBookOwner = async (connection, idx, inputPassword) => {
  if (!inputPassword) {
    return { ok: false, message: "비밀번호를 입력해주세요." };
  }

  const result = await connection.execute(guestBookOwnerSqlQuery, { idx });
  if (result.rows.length === 0) {
    return { ok: false, message: "게시글을 찾을 수 없습니다." };
  }

  // 조회 컬럼 순서: id, password, member_create
  const row = result.rows[0];
  const writerId = row[0];
  const savedPassword = row[1];
  const memberCreate = row[2];

  // 회원 글
  if (memberCreate === "Y") {
    const isCorrect = await isUserPasswordCorrect(
      connection,
      toText(writerId),
      inputPassword
    );
    if (!isCorrect) {
      return { ok: false, message: "계정 비밀번호가 일치하지 않습니다." };
    }
    return { ok: true };
  }

  // 비회원 글 (저장된 비밀번호가 없으면 수정/삭제할 수 없다)
  if (!savedPassword || toText(savedPassword) !== inputPassword) {
    return { ok: false, message: "비밀번호가 일치하지 않습니다." };
  }
  return { ok: true };
};

// 방명록 글 등록/수정
// - index 가 없으면 새 글 등록
// - index 가 있으면 글쓴이 확인(비밀번호) 후 제목/내용 수정
const guestBookCreate = async (connection, req) => {
  const data = req.body; // JSON 데이터는 req.body에 저장됩니다.
  const title = toText(data.title);
  const contents = toText(data.contents);
  const id = toText(data.id);
  const pw = toText(data.password);
  const member_create = toText(data.member_create);
  const index = data.index;

  // ※ 비밀번호가 로그에 남지 않도록 pw 는 찍지 않는다.
  console.log("guestBookCreate - title, id, index:", title, id, index);

  // 1) 수정
  const isModify = index !== undefined && index !== null && index !== "";
  if (isModify) {
    const idx = toText(index);
    const ownerCheck = await checkGuestBookOwner(connection, idx, pw);
    if (!ownerCheck.ok) {
      return { code: "0001", message: ownerCheck.message };
    }

    await connection.execute(guestBookUpdateSqlQuery, { title, contents, idx });
    await connection.commit();
    return { code: "0000", message: "수정 성공" };
  }

  // 2) 새 글 등록
  await connection.execute(guestBookInsertSqlQuery, {
    title,
    contents,
    id,
    pw,
    member_create,
  });
  await connection.commit();
  return { code: "0000", message: "등록 성공" };
};

// 방명록 글 삭제 (실제로 지우지 않고 SHOW='N' 으로 숨김)
// - 글쓴이 확인(비밀번호) 후 처리
const guestBookDelete = async (connection, req) => {
  const idx = toText(req.body.index);
  const pw = toText(req.body.password);
  console.log("guestBookDelete - index:", idx);

  const ownerCheck = await checkGuestBookOwner(connection, idx, pw);
  if (!ownerCheck.ok) {
    return { code: "0001", message: ownerCheck.message };
  }

  await connection.execute(guestBookDeleteSqlQuery, { idx });
  await connection.commit();
  return { code: "0000", message: "삭제 성공" };
};

const guestBookReplyList = (connection, { index }) => {
  return new Promise((resolve, reject) => {
    console.log("guestBookReplyList", index);
    connection.execute(
      guestBookReplyListSqlQuery,
      { guestbook_fk: toText(index) },
      (err, result) => {
        if (err) {
          console.error("2:", err.message);
          reject(err); // 에러 발생 시 reject를 호출하여 프로미스를 거부합니다.
          return;
        }
        const rows = result.rows;
        const jsonData = rows.map((row, idx) => {
          return {
            creation_timestamp: convertToKoreanTime(row[0]),
            id: row[1],
            contents: row[2],
            index: row[3],
            member_create: row[4],
            guestbook_fk: row[5],
          };
        });
        // console.log("jsonData",jsonData)
        resolve(jsonData); // 성공 시 resolve를 호출하여 프로미스를 해결합니다.
      }
    );
  });
};

// 댓글 등록 (댓글은 수정/삭제 기능이 없다)
const guestBookReplyCreate = async (connection, req) => {
  return new Promise((resolve, reject) => {
    const data = req.body; // JSON 데이터는 req.body에 저장됩니다.
    const binds = {
      contents: toText(data.contents),
      id: toText(data.id),
      member_create: toText(data.member_create),
      guestbook_fk: toText(data.guestbook_fk),
    };
    console.log("guestBookReplyCreate - id, guestbook_fk:", binds.id, binds.guestbook_fk);

    connection.execute(guestBookReplyInsertSqlQuery, binds, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err);
        return;
      }
      // 변경 내용을 모두 반영하고 커밋 수행
      connection.commit((commitErr) => {
        if (commitErr) {
          console.error("Commit error:", commitErr.message);
          reject(commitErr);
          return;
        }
        const jsonData = { code: "0000", message: "등록 성공" };
        resolve(jsonData);
      });
    });
  });
};

const visitLog = async (connection, req) => {
  return new Promise((resolve, reject) => {
    const data = req; // { ip, city }

    const ip = data.ip;
    const city = data.city;
    console.log("ip, city", ip, city);

    const binds = {
      ip: toText(ip),
      city: toText(city),
    };

    connection.execute(visitLogSqlQuery, binds, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err);
        return;
      }
      // 변경 내용을 모두 반영하고 커밋 수행
      connection.commit((commitErr) => {
        if (commitErr) {
          console.error("Commit error:", commitErr.message);
          reject(commitErr);
          return;
        }
        const jsonData = { code: "0000", message: "등록 성공" };
        resolve(jsonData);
      });
    });
  });
};
const visitCnt = async (connection) => {
  console.log("visitCnt,isitCntSqlQuery");
  return new Promise((resolve, reject) => {
    connection.execute(visitCntSqlQuery, (err, result) => {
      if (err) {
        console.error("2:", err.message);
        reject(err); // 에러 발생 시 reject를 호출하여 프로미스를 거부합니다.
        return;
      }
      const rows = result.rows;
      const jsonData = rows.map((row) => {
        return {
          total: row[0],
          today: row[1],
        };
      });
      resolve(jsonData); // 성공 시 resolve를 호출하여 프로미스를 해결합니다.
    });
  });
};

// =====================================================================
// 사용자 정보 수정
// - 두 기능 모두 "현재 비밀번호"로 본인 확인을 먼저 한다.
// =====================================================================

// 비밀번호 변경
const updatePassword = async (connection, req) => {
  const id = toText(req.body.id);
  const currentPassword = toText(req.body.currentPassword);
  const newPassword = toText(req.body.newPassword);

  // 1) 현재 비밀번호가 맞는지 확인
  const isCorrect = await isUserPasswordCorrect(connection, id, currentPassword);
  if (!isCorrect) {
    return {
      code: "0001",
      message: "현재 비밀번호가 일치하지 않습니다.",
    };
  }

  // 2) 비밀번호 업데이트
  await connection.execute(updatePasswordSqlQuery, { id, newPassword });
  await connection.commit();
  return {
    code: "0000",
    message: "비밀번호가 성공적으로 변경되었습니다.",
  };
};

// 이메일 변경
// ※ 예전에는 아이디만 알면 남의 이메일을 바꿀 수 있었다. → 현재 비밀번호 확인 추가
const updateEmail = async (connection, req) => {
  const id = toText(req.body.id);
  const currentPassword = toText(req.body.currentPassword);
  const newEmail = toText(req.body.newEmail);

  // 1) 현재 비밀번호가 맞는지 확인
  const isCorrect = await isUserPasswordCorrect(connection, id, currentPassword);
  if (!isCorrect) {
    return {
      code: "0001",
      message: "현재 비밀번호가 일치하지 않습니다.",
    };
  }

  // 2) 이메일 업데이트
  await connection.execute(updateEmailSqlQuery, { id, newEmail });
  await connection.commit();
  return {
    code: "0000",
    message: "이메일이 성공적으로 변경되었습니다.",
  };
};

module.exports = {
  main,
  saveUser,
  loginUser,
  guestBookList,
  guestBookCount,
  guestBookCreate,
  guestBookReplyList,
  guestBookReplyCreate,
  guestBookDelete,
  visitLog,
  visitCnt,
  oneDaySql,
  guestBookDetail,
  updatePassword,
  updateEmail,
};
