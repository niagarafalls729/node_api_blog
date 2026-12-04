module.exports = {
  apps: [{
    name: "backend-api",
    script: "./app.js",
    instances: 2, // 2~3개 권장 (CPU 코어 수에 맞춤)
    exec_mode: "cluster", // 클러스터 모드 (여러 프로세스 실행)
    // 운영 서버에서는 파일 감시(watch)를 끈다.
    //  - 켜 두면 git pull 도중이나 설정 파일 수정 중에 반쯤 바뀐 상태로 자동 재시작되어 장애가 날 수 있다.
    //  - 코드를 바꾼 뒤에는 직접 재시작한다: pm2 restart backend-api
    watch: false,
    ignore_watch: ["node_modules", "log", "public/uploads", "public/crawled_images", "*.log"], // (watch 를 다시 켤 때) 변경 감지 제외 경로
    env: {
      NODE_ENV: "production"
    }
  }]
}
