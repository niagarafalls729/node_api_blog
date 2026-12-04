const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

// =====================================================================
// 에디터 이미지 업로드 설정 (multer)
//
// ※ 업로드된 파일은 /uploads 경로로 그대로 공개된다. (express.static)
//   html, svg, js 같은 파일이 올라가면 그 주소를 연 사람의 브라우저에서 실행될 수 있어서
//   이미지 형식만 받는다.
// =====================================================================

// 업로드를 허용하는 확장자와 MIME 타입 (둘 다 맞아야 통과)
const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

// 허용된 이미지 파일인지 확인
const isAllowedImage = (file) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const isAllowedExtension = ALLOWED_IMAGE_EXTENSIONS.includes(ext);
  const isAllowedMimeType = ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype);
  return isAllowedExtension && isAllowedMimeType;
};

// multer 설정
const upload = multer({
  storage: multer.diskStorage({
    // 저장할 장소
    destination(req, file, cb) {
      cb(null, "public/uploads");
    },
    // 저장할 이미지의 파일명
    // - 원본 파일명은 쓰지 않는다. (한글이 깨지거나 #, ?, % 같은 문자가 URL 을 망가뜨리는 문제 방지)
    // - 현재시간밀리초 + 랜덤 문자열 + 확장자 → 겹치지 않는 이름
    filename(req, file, cb) {
      const ext = path.extname(file.originalname).toLowerCase();
      const randomText = crypto.randomBytes(8).toString("hex");
      cb(null, `${Date.now()}_${randomText}${ext}`);
    },
  }),
  // 이미지가 아니면 저장하지 않고 에러를 넘긴다. (app.js 의 /img 라우터에서 400 으로 응답)
  fileFilter(req, file, cb) {
    if (isAllowedImage(file)) {
      cb(null, true);
      return;
    }
    cb(
      new Error("이미지 파일(jpg, jpeg, png, gif, webp)만 업로드할 수 있습니다.")
    );
  },
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB 파일 크기 제한
  },
});

module.exports = {
  upload,
};
