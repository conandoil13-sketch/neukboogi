# 늑북이런

합정역에서 삼성역까지의 단일 러닝 코스를 따라가는 고정 경로 러닝 앱 MVP입니다.

## 현재 구현

- Leaflet + OpenStreetMap 기반 실제 지도
- `합정역 → 삼성역` 고정 경로 폴리라인 렌더링
- 브라우저 `Geolocation` 기반 현재 위치 추적
- 늑대거북이 2프레임 GPS 캐릭터 마커
- GPS 없이 코스를 따라가는 시뮬레이션 모드
- 경로 이탈 거리 계산
- 코스 기준 진행률 계산

## 실행 방법

1. 정적 서버로 프로젝트를 실행합니다.
2. 브라우저에서 출력된 로컬 주소를 엽니다.
3. `러닝 시작`으로 GPS 추적, `시뮬레이션`으로 데모 이동을 확인합니다.

예시:

```bash
python3 -m http.server 4173
```

## 구조

- [index.html](/Users/alltimesuho/Desktop/코딩/nuekbookrun/index.html): 메인 화면
- [styles.css](/Users/alltimesuho/Desktop/코딩/nuekbookrun/styles.css): UI 스타일
- [src/course.js](/Users/alltimesuho/Desktop/코딩/nuekbookrun/src/course.js): 고정 코스 좌표
- [src/geo.js](/Users/alltimesuho/Desktop/코딩/nuekbookrun/src/geo.js): 거리, 진행률, 이탈 계산
- [src/config.js](/Users/alltimesuho/Desktop/코딩/nuekbookrun/src/config.js): 지도/시뮬레이션/마커 설정
- [src/app.js](/Users/alltimesuho/Desktop/코딩/nuekbookrun/src/app.js): 지도, GPS, 시뮬레이션 연결

## 다음으로 바로 붙일 기능

- 실제 도로 기준으로 더 촘촘한 좌표 샘플링
- 러닝 시작/일시정지/종료 기록 저장
- 구간별 페이스, 예상 도착 시간, 음성 안내
- 서버 연동과 사용자 기록 히스토리
