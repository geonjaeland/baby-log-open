# 🍼 아이 하루

수유, 유축한 모유 보관량, 수면, 기저귀, 체온과 약, 성장, 예방접종을 가족이 함께 기록하는 웹앱입니다. 아이폰 홈 화면에 추가해서 앱처럼 씁니다.

👉 **[소개와 설치 방법 보기](https://geonjaeland.github.io/baby-log-open/)** · **[설치 없이 체험해 보기](https://geonjaeland.github.io/baby-log-open/demo/)**

**각자 자기 앱을 만들어 쓰는 방식입니다.** 기록은 내 Supabase 데이터베이스에만 저장되고, 이 코드를 만든 사람이나 다른 사용자는 볼 수 없습니다.

> ⚠️ **의료 앱이 아닙니다.** 해열제 양과 간격, 모유 보관 기한, 수유·수면 해석은 일반 기준으로 계산한 참고용이고, 의사나 약사의 검토를 받지 않았습니다.
> 우리 아이에게 맞는지 약국이나 소아과에서 먼저 확인하고, 약 설명서와 의사의 말을 우선하세요.

## 만들기 (한 집에 한 사람만, 한 번만)

준비물은 [깃허브](https://github.com/signup) 계정 하나입니다. Vercel은 깃허브로 로그인하고, Supabase는 Vercel 계정으로 이어집니다.

[![내 앱 만들기](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fgeonjaeland%2Fbaby-log-open&project-name=baby-log&repository-name=baby-log&env=SETUP_CODE&envDescription=%EC%9A%B0%EB%A6%AC%20%EA%B0%80%EC%A1%B1%EB%A7%8C%20%EC%95%84%EB%8A%94%20%EC%84%A4%EC%A0%95%20%EC%BD%94%EB%93%9C%20%2812%EC%9E%90%20%EC%9D%B4%EC%83%81%29.%20%EC%B2%98%EC%9D%8C%20%EB%A1%9C%EA%B7%B8%EC%9D%B8%ED%95%A0%20%EB%95%8C%20%EC%8D%A8%EC%9A%94.&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%7D%5D)

1. 위 버튼을 누르고 **깃허브로 로그인**합니다.
2. 내 깃허브에 코드를 복사할 저장소를 만듭니다. **Private(비공개)** 를 고르세요.
3. **Supabase** 데이터베이스를 추가합니다. 요금제는 **Free**, 지역은 한국이나 일본처럼 가까운 곳을 고릅니다.
4. `SETUP_CODE` 칸에 **설정 코드**를 정해 넣습니다. 추측하기 어려운 **12자 이상**으로 정하고 따로 적어 두세요. 가족 말고는 알려주지 마세요.
5. **Deploy**를 누르고 기다렸다가, 만들어진 앱 주소를 엽니다.

화면 순서나 이름은 Vercel이 바꿀 수 있습니다.

## 아이폰에서 쓰기

1. Safari로 앱 주소를 열고 공유 버튼 → **홈 화면에 추가**를 누릅니다.
2. 홈 화면의 앱을 열어 이름과 설정 코드로 로그인하고, 아이 이름과 생일을 적습니다.
3. 가족에게는 앱 주소와 **설정 → 가족 초대**의 코드를 보냅니다. 가족은 따로 가입하지 않아도 됩니다.
4. 시리와 단축어로 기록하려면 **설정 → 단축어 위젯 만들기**의 안내를 따릅니다.
5. 홈 화면에서 기록을 보려면 무료 앱 [Scriptable](https://scriptable.app)을 설치하고 **설정 → 기록이 보이는 위젯 만들기**에서 코드를 복사해 붙여 넣습니다. 위젯은 아이폰이 정한 때에 바뀌므로 바로 보려면 🔄 표시 쪽을 누릅니다. 코드에는 기록을 보고 적을 수 있는 키가 들어 있으니 가족 외에는 보내지 마세요.

휴대폰을 잃어버리면 **설정 → 연결된 기기**에서 그 기기를 끊으세요.

## 잘 안 될 때

- **"데이터베이스가 아직 연결되지 않았어요"**: Vercel 프로젝트의 **Storage**에서 Supabase를 만들어 연결한 다음, **Deployments**에서 마지막 배포를 **Redeploy** 합니다.
- **"설정 코드가 아직 없어요 / 너무 짧아요"**: **Settings → Environment Variables**에서 `SETUP_CODE`를 12자 이상으로 넣고 **Redeploy** 합니다.
- **설정 코드를 잊었어요**: 같은 곳에서 새 코드로 바꾸고 **Redeploy** 합니다. 기록은 그대로 남습니다.
- **오래 안 쓰다가 열었더니 안 돼요**: Supabase 무료 요금제는 한동안 쓰지 않으면 멈출 수 있습니다. Vercel의 **Storage → Open in Supabase**에서 다시 켜세요.

## 알아두세요

- 아이의 건강 기록은 민감한 정보입니다. 설정 코드와 초대 코드를 공개된 곳에 올리지 마세요.
- **설정 → 백업하기**에서 엑셀용 파일(CSV)과 전체 백업(JSON) 중 하나나 둘 다 골라 보냅니다. 아이폰에서는 공유 창에서 구글 드라이브나 파일 앱을 고릅니다. 분기가 바뀌면 백업할 때까지 오늘 화면에 알림이 뜹니다.
- Supabase 무료 요금제에는 자동 백업이 없습니다. 되살릴 때는 **설정 → 백업 불러오기**에서 JSON 파일을 고릅니다. 없는 기록만 더하고, 있는 기록은 바꾸지 않습니다.
- 단축어에 붙여 넣는 링크는 열쇠와 같습니다. 아는 사람은 기록을 남길 수 있으니 남에게 보내지 마세요. 새어 나갔다면 **설정 → 연결된 기기**에서 끊으세요.
- 이 저장소가 바뀌어도 이미 만든 앱은 자동으로 바뀌지 않습니다.
- 무료 요금제의 한도와 조건은 Vercel과 Supabase에서 확인하세요.
- 있는 그대로 제공하며, 문제가 생겨도 만든 사람이 책임지지 않습니다.

## 개발

```
npm install
export POSTGRES_URL=postgres://postgres:비밀번호@localhost:5432/postgres   # 내 컴퓨터의 연습용 Postgres
SETUP_CODE=연습용-설정-코드-1234 npm run dev   # http://localhost:8787
OPEN_ACCESS=yes npm run dev                    # 로그인 없이. 인터넷에 올릴 때는 쓰지 마세요
npm test
```

## 라이선스

코드와 그림은 [MIT](LICENSE), 글씨체는 [SIL Open Font License 1.1](public/fonts/LICENSE.txt)입니다.
