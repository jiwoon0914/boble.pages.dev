# 보블 iOS 앱 만들기

iOS 앱은 Mac의 Xcode에서만 빌드할 수 있어요.

## 준비물
- Mac, Xcode (App Store에서 무료)
- Node.js 20 이상 (https://nodejs.org)
- Apple ID (무료 계정으로도 내 아이폰에 7일짜리 설치 가능, 1년짜리·앱스토어 배포는 유료 개발자 계정 연 129,000원)

## 순서
1. 이 폴더(boble-app)를 Mac에 풀고 터미널에서 폴더로 이동해요.
2. `npm install`
3. `npm run build && npx cap sync ios`
4. `npx cap open ios` → Xcode가 열려요.
5. 왼쪽에서 **App** 프로젝트 → **Signing & Capabilities** → Team에서 내 Apple ID를 골라요.
   Bundle Identifier가 겹친다고 나오면 `com.boble.app` 뒤에 아무 글자나 붙여요 (예: `com.boble.app.jiwoon`).
6. 아이폰을 USB로 연결하고 위쪽 기기 목록에서 고른 뒤 ▶ 버튼을 눌러요.
7. 아이폰에서 **설정 → 일반 → VPN 및 기기 관리**에서 내 Apple ID를 신뢰하면 앱이 열려요.
   (iOS 16 이상은 **설정 → 개인정보 보호 및 보안 → 개발자 모드**도 켜야 해요.)

## 앱 파일(.ipa)로 뽑기 / 앱스토어 올리기
Xcode 메뉴 **Product → Archive** → **Distribute App**. 유료 개발자 계정이 필요해요.
