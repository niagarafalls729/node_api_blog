// =====================================================================
// SQL 쿼리 모음
//
// ※ SQL 인젝션 방지 규칙
//   - 사용자가 보낸 값은 SQL 문자열에 직접 이어 붙이지 않는다.
//     (예전 방식: `WHERE id = '${id}'`  → 값에 따옴표를 넣으면 SQL 이 바뀌어 버린다)
//   - 값이 들어갈 자리는 바인드 변수(:이름)로 쓰고,
//     실제 값은 sqlExecute 에서 connection.execute(sql, binds) 의 binds 객체로 따로 넘긴다.
//   - 바인드 변수 이름으로 오라클 예약어(index, date, level, size 등)는 쓰지 않는다.
//     → 글 번호는 :idx 로 쓴다.
// =====================================================================

// 경력/프로젝트 목록 (바인드 값 없음)
const mainSqlQuery = `
  SELECT A.company, A.employment_from, A.employment_to,
  B.PROJECT_NM, B.project_from, B.project_to, B.description, B.tech_stack, B.my_work ,nvl(B.link,' ') as link
  FROM experience A
  LEFT JOIN experience_sub B
  ON A.company_cd = B.company_cd
  ORDER BY A.employment_from desc, B.project_from desc
`;

// ---------------------------------------------------------------------
// 회원
// ---------------------------------------------------------------------

// 회원가입
// binds: { id, pw, email }
const saveUserSqlQuery = `
  INSERT INTO BLOG_USER (id, pw, email) VALUES (:id, :pw, :email)
`;

// 로그인
// binds: { id, pw }
// 응답에 필요한 아이디/이메일만 조회한다. (비밀번호 컬럼은 꺼내지 않음)
const loginUserSqlQuery = `
  SELECT id, email FROM BLOG_USER WHERE id = :id AND pw = :pw AND ROWNUM = 1
`;

// 아이디/비밀번호가 맞는지 확인 (본인 확인용)
// binds: { id, pw }
const verifyPasswordSqlQuery = `
  SELECT COUNT(*) as count FROM BLOG_USER WHERE id = :id AND pw = :pw
`;

// 비밀번호 변경
// binds: { id, newPassword }
const updatePasswordSqlQuery = `
  UPDATE BLOG_USER SET pw = :newPassword WHERE id = :id
`;

// 이메일 변경
// binds: { id, newEmail }
const updateEmailSqlQuery = `
  UPDATE BLOG_USER SET email = :newEmail WHERE id = :id
`;

// ---------------------------------------------------------------------
// 방명록
// ---------------------------------------------------------------------

// 방명록 목록 (페이지네이션)
// binds: { minRow, maxRow }  + 특정 글만 볼 때(hasIndex = true) { idx }
// ※ 글 비밀번호(password)는 화면으로 내려보내면 안 되므로 조회하지 않는다.
const guestBookListSqlQuery = (hasIndex) => {
  let query = `SELECT * FROM (
    SELECT a.*, ROWNUM rnum FROM (
      SELECT g.title, g.creation_timestamp, g.id, g.contents, g.idx, g.member_create, NVL(r.reply_count, 0) as reply_count FROM guestBook g
      LEFT JOIN (
        SELECT guestbook_fk, COUNT(*) as reply_count
        FROM guestBook_reply
        GROUP BY guestbook_fk
      ) r ON g.idx = r.guestbook_fk
      WHERE g.SHOW='Y'`;

  if (hasIndex) {
    query += ` AND g.idx = :idx`;
  }

  query += ` ORDER BY g.idx DESC
    ) a WHERE ROWNUM <= :maxRow
  ) WHERE rnum > :minRow`;

  return query;
};

// 방명록 전체 글 수 (바인드 값 없음)
const guestBookCountSqlQuery = () => {
  return `SELECT COUNT(*) as total FROM guestBook WHERE SHOW='Y'`;
};

// 방명록 글 1건 조회
// binds: { idx }
// ※ 글 비밀번호(password)는 화면으로 내려보내면 안 되므로 조회하지 않는다.
const guestBookDetailSqlQuery = `
  SELECT title, creation_timestamp, id, contents, idx, member_create
  FROM guestBook
  WHERE SHOW = 'Y' AND idx = :idx
`;

// 수정/삭제 전에 글쓴이를 확인하기 위한 조회 (서버 안에서만 사용, 화면으로 내려보내지 않음)
// binds: { idx }
const guestBookOwnerSqlQuery = `
  SELECT id, password, member_create
  FROM guestBook
  WHERE SHOW = 'Y' AND idx = :idx
`;

// 방명록 새 글 등록
// binds: { title, contents, id, pw, member_create }
const guestBookInsertSqlQuery = `
  INSERT INTO guestBook (title, contents, id, password, member_create)
  VALUES (:title, :contents, :id, :pw, :member_create)
`;

// 방명록 글 수정 (제목/내용만)
// binds: { title, contents, idx }
const guestBookUpdateSqlQuery = `
  UPDATE guestBook SET title = :title, contents = :contents WHERE idx = :idx
`;

// 방명록 글 삭제 (실제로 지우지 않고 SHOW='N' 으로 숨김)
// binds: { idx }
const guestBookDeleteSqlQuery = `
  UPDATE guestBook SET show = 'N' WHERE idx = :idx
`;

// ---------------------------------------------------------------------
// 방명록 댓글
// ---------------------------------------------------------------------

// 댓글 목록
// binds: { guestbook_fk }
const guestBookReplyListSqlQuery = `
  SELECT * FROM guestBook_reply WHERE guestbook_fk = :guestbook_fk ORDER BY creation_timestamp
`;

// 댓글 등록
// binds: { contents, id, member_create, guestbook_fk }
// ※ 화면 안내("댓글 삭제 및 수정 불가능")대로 댓글은 등록만 된다.
//   예전에는 index 를 같이 보내면 UPDATE 가 실행돼서, 아무나 남의 댓글을 고칠 수 있었다. → 제거
const guestBookReplyInsertSqlQuery = `
  INSERT INTO guestBook_reply (contents, id, member_create, guestbook_fk)
  VALUES (:contents, :id, :member_create, :guestbook_fk)
`;

// ---------------------------------------------------------------------
// 방문자
// ---------------------------------------------------------------------

// 방문 기록 저장
// binds: { ip, city }
const visitLogSqlQuery = `
  INSERT INTO visit_log (ip, city) VALUES (:ip, :city)
`;

// 전체/오늘 방문자 수 (바인드 값 없음)
const visitCntSqlQuery = `
  SELECT
      total_visitors.total,
      today_visitors.today
  FROM
      (SELECT COUNT(*) as total FROM visit_log) total_visitors,
      (SELECT COUNT(*) as today FROM visit_log WHERE TRUNC(datetime) = TRUNC(SYSDATE)) today_visitors
 `;

// 매일 실행하는 조회 작업 (바인드 값 없음)
const oneDaySqlQuery = `
  SELECT * FROM visit_log
  `;

module.exports = {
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
};
