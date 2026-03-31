# Simple Service 실행 가이드

간단한 TODO/공지 보드 서비스를 로컬에서 실행하고 검증하는 방법입니다.

## 요구사항

- Node.js 18 이상

## 실행

```bash
cd simple-service-todo-notice
npm start
```

기본 포트는 `3000`이며 `http://localhost:3000`에서 UI를 확인할 수 있습니다.

## 테스트(서비스 검증 런)

```bash
cd simple-service-todo-notice
npm test
```

## Vercel 배포

이 저장소는 `vercel.json` + `api/index.js` 설정으로 배포됩니다.

```bash
vercel --prod --yes
```

포함된 자동 검증 항목:

- `GET /health` 헬스 체크
- TODO API CRUD (`/api/todos`)
- 공지 API CRUD (`/api/notices`)
- 유효성 검증/404 오류 응답

## 수동 API 확인 예시

```bash
curl -s http://localhost:3000/health
curl -s -X POST http://localhost:3000/api/todos -H 'Content-Type: application/json' -d '{"title":"문서 정리"}'
curl -s -X POST http://localhost:3000/api/notices -H 'Content-Type: application/json' -d '{"message":"배포 점검"}'
```
