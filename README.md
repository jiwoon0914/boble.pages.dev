# 보블

남성 의류 쇼핑 앱. React + Vite로 만들었고, 웹 앱·안드로이드·iOS로 쓸 수 있어요.

## 아이폰에 설치
1. Safari에서 이 저장소의 GitHub Pages 주소를 열어요.
2. 공유 버튼 → **홈 화면에 추가**.

## 개발
```
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 에 배포용 빌드
```
`main` 브랜치에 올리면 GitHub Actions가 GitHub Pages에 자동으로 배포해요.

## 앱으로 빌드 (Capacitor)
- 안드로이드: `npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`
- iOS (Mac 필요): `iOS-설치방법.md` 참고
