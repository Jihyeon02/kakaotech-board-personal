# 🏠 개인 공간과 관계를 중심으로 한 커뮤니티 Backend

> 미니홈피의 개인 공간과 블로그의 기록 경험을 결합하고, 사용자 검색이 친구 관계와 새로운 공간 탐색으로 이어지도록 기획한 커뮤니티입니다.

## 기획 배경
이 프로젝트는 **게시글보다 사람을 오래 기억할 수 있는 커뮤니티**를 목표로 합니다. 모든 사용자에게 미니홈피나 블로그 같은 개인 공간을 제공하고, 작성한 글과 사진, 프로필, 친구 관계가 한 공간에 쌓이도록 기획했습니다.

검색 역시 정보를 찾는 데서 끝나지 않습니다. 사용자를 검색해 개인 공간으로 이동하고, 그 사용자의 게시글을 다시 검색하고, 친구 신청을 보내 관계를 맺은 뒤 새로운 사람과 공간을 발견하는 흐름으로 확장합니다.

### 기존 커뮤니티와의 차별점

| 구분 | 일반적인 게시판형 커뮤니티 | 이 프로젝트가 지향하는 경험 |
| --- | --- | --- |
| 중심 단위 | 주제와 게시글 | 사용자와 개인 공간 |
| 작성자 페이지 | 작성글을 단순 나열하는 보조 화면 | 프로필·글·사진·관계를 모은 하나의 공간 |
| 검색의 목적 | 원하는 글이나 계정을 찾으면 종료 | 사용자 발견 → 공간 방문 → 관계 형성으로 연결 |
| 관계 | 팔로우 수치나 일방향 구독 | 요청과 수락으로 형성되는 양방향 친구 관계 |
| 탐색 확장 | 인기순·최신순 중심 | 친구, 공통 친구, 2촌 관계를 활용한 사람 중심 탐색 |
| 기록 경험 | 전체 피드에 게시물을 노출 | 전체 게시판과 개인 공간에 같은 기록이 축적 |

### 기획한 사용자 흐름

```mermaid
flowchart LR
    A[회원가입 및 로그인] --> B[전체 게시판에서 기록 작성]
    B --> C[사용자 또는 게시글 검색]
    C --> D[사용자의 개인 공간 방문]
    D --> E[해당 사용자의 게시글 안에서 검색]
    D --> F[친구 신청]
    F --> G[양방향 친구 관계 형성]
    G --> H[공통 친구와 2촌 공간 탐색]
```

### 설계 질문

- 검색 결과를 어떤 기준으로 보여줘야 사용자가 원하는 사람과 기록을 빠르게 찾을 수 있을까?
- 사용자 검색 결과에 친구 관계를 어떻게 결합해야 검색과 관계 기능이 따로 놀지 않을까?
- 친구 신청을 수락하는 순간 두 사용자의 관계를 어떻게 일관되게 저장할까?
- DB 트랜잭션과 S3 작업의 성공·실패 시점이 다를 때 데이터 불일치를 어떻게 줄일까?
- 목록 API에서 이미지 한 장을 보여주기 위해 불필요한 컬렉션 조회나 S3 요청을 만들지 않으려면 어떻게 해야 할까?

## 구현 현황과 로드맵

기능을 하나씩 끝까지 고도화한 뒤 다음 기능으로 넘어가기보다, 먼저 전체 사용자 흐름을 완성하고 그 위에 관계 정보를 단계적으로 결합하는 방식으로 계획했습니다.

| 단계 | 검색 | 친구 관계 | 개인 공간 |
| --- | --- | --- | --- |
| **1. 기본 구현 — 완료** | 닉네임 부분 검색과 관련도 정렬, 제목·본문 검색, 특정 작성자 게시글 검색, Slice 페이지네이션 | 신청, 받은·보낸 신청 조회, 수락·거절, 친구 목록·삭제, Redis 친구 목록 캐시 | 게시글에 작성자 정보와 첫 이미지 제공, `authorId` 기반 작성자 게시글 필터, S3 다중 이미지 |
| **2. 확장** | 최근 검색어, 사용자 결과에 현재 관계와 공통 친구 수 표시, 비활성·차단 사용자 제외 | 공통 친구 표시, 2촌 관계 조회, 2촌 기반 친구 추천 | 전용 개인 공간 화면, 프로필 소개, 글·사진 모아보기, 공간 안 게시글 검색 |
| **3. 고도화** | `친구 → 공통 친구가 있는 2촌 → 일반 사용자` 순의 관계 기반 재정렬, 데이터 증가에 따른 인덱스 검증 | 추천 사유 제공, 중복 추천 방지, 관계 변경 시 추천 결과 갱신 | 관계에 따른 공개 범위와 탐색 경험 개인화 |

관심사나 활동 점수를 결합한 추천은 현재 범위를 크게 넘어가므로 우선순위에서 제외했습니다. 먼저 RDB에 존재하는 친구 관계와 공통 친구 데이터를 충분히 활용하고, 실제 데이터와 성능 측정 결과가 쌓인 뒤 별도 추천 모델의 필요성을 판단합니다.

### 개발 정보

- 개발 형태: 백엔드 개인 프로젝트
- Backend: Java/Spring Boot
- Frontend 연동: Vanilla JavaScript + Express 정적 서버 및 프록시
- Frontend Repository: [4-stella-community-FE](https://github.com/100-hours-a-week/4-stella-community-FE)

## 개발 인원 및 기간
- 개발 기간: 2026-06-06 ~ 2026-08-09
- 개발 인원 : 1명

## 기술 스택

| 구분 | 기술 | 사용 목적 |
| --- | --- | --- |
| Language | Java 25 | 백엔드 애플리케이션 구현 |
| Framework | Spring Boot 4.0.6 | REST API 및 애플리케이션 구성 |
| ORM | Spring Data JPA, Hibernate | 도메인 영속화와 트랜잭션 관리 |
| Query | Querydsl 5.1 | 검색 조건, 우선순위 정렬, 동적 작성자 필터 구현 |
| Database | MySQL | 사용자, 게시글, 친구 관계, 이미지 메타데이터 저장 |
| Cache | Redis | 친구 목록 캐시와 변경 시 캐시 무효화 |
| Security | Spring Security, JWT | Access/Refresh Token 기반 인증 |
| Storage | AWS S3 | 게시글 다중 이미지 저장 |
| Test | JUnit 5, Spring Boot Test | 검색·친구 관계·JWT 필터 단위/통합 테스트 |
| Build/Infra | Gradle, Docker, Docker Compose | 빌드 및 실행 환경 구성 |

## 주요 기능

### 1. 회원과 인증

- 회원 생성·조회·수정·삭제
- 이메일 기반 로그인
- Access Token과 Refresh Token 분리
- Refresh Token을 HttpOnly 쿠키로 전달하고 DB에 저장
- 토큰 재발급 시 Refresh Token Rotation 적용
- JWT 필터에서 토큰 서명·만료·타입을 검증하고 인증 사용자 주입

### 2. 게시글

- 게시글 생성·목록·상세·수정·삭제
- 최신순 목록 조회와 `Slice` 기반 페이지네이션
- 작성자 닉네임과 프로필 이미지 URL을 응답에 포함
- 목록에서는 각 게시글의 첫 번째 이미지만 썸네일로 반환
- 페이지에 포함된 게시글 ID를 기준으로 첫 이미지를 일괄 조회하여 게시글별 이미지 컬렉션 조회 방지

### 3. 게시글 이미지와 S3

- 한 요청에서 여러 이미지 업로드
- 이미지별 업로드 순서(`sortOrder`) 보존
- JPEG, PNG, GIF, WebP 지원
- 한 번에 최대 30장, 이미지당 최대 20MB 검증
- DB에는 S3 Key, URL, 원본 파일명, 크기, Content-Type, 순서 저장
- 업로드 도중 일부 파일이 실패하면 이미 업로드된 S3 객체를 보상 삭제
- S3 업로드 후 DB 트랜잭션이 롤백되면 업로드 객체 삭제
- 이미지 삭제는 DB 커밋 이후 S3 객체를 삭제하여 DB 롤백과의 불일치 방지

### 4. 사용자 검색

- 닉네임 부분 일치 검색
- 검색어 앞뒤 공백 제거
- 검색 결과 우선순위: `정확 일치 → 접두어 일치 → 그 외 부분 일치`
- 동일 우선순위에서는 `userId ASC`를 최종 정렬 키로 사용해 페이지 결과 고정
- 기본 20개, 요청 가능한 페이지 크기 최대 50개

```text
keyword = "별"

1순위: 별
2순위: 별이, 별빛
3순위: 샛별, 작은별
```

### 5. 게시글 검색

- 제목과 본문에서 검색어 전체 문자열 부분 일치
- 검색 결과 우선순위: `제목 일치 → 본문 일치 → 최신순 → postId DESC`
- `authorId`가 있으면 특정 사용자가 작성한 게시글 안에서 검색
- 검색어 앞뒤 공백 제거
- 기본 20개, 요청 가능한 페이지 크기 최대 50개
- `pageSize + 1`개를 조회해 전체 개수 쿼리 없이 다음 페이지 여부 판단
- 검색 목록에서도 첫 번째 이미지를 Querydsl 서브쿼리와 조인으로 함께 조회
- 검색 과정에서 PostImage 컬렉션을 초기화하거나 S3에 추가 요청하지 않음

### 6. 친구 관계

- 친구 신청 생성
- 받은 신청·보낸 신청 목록 조회
- 친구 신청 수락·거절
- 자기 자신에게 신청, 이미 맺어진 관계, 양방향 중복 대기 신청 방지
- 신청 수락 시 `(A → B)`, `(B → A)` 두 행을 같은 트랜잭션에서 생성
- 신청 처리 시 비관적 쓰기 잠금으로 중복 수락 경쟁 방지
- 현재 친구 목록 조회 및 친구 삭제
- 친구 목록을 Redis에 10분간 캐시
- 친구 수락·삭제 시 양쪽 사용자의 캐시를 함께 무효화

## API

### 회원·인증

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `POST` | `/v1/users/members` | 회원가입 |
| `GET` | `/v1/users/members/{userId}` | 회원 조회 |
| `PUT` | `/v1/users/members/{userId}` | 회원정보 수정 |
| `DELETE` | `/v1/users/members/{userId}` | 회원 탈퇴 |
| `POST` | `/users/login` | 로그인 및 토큰 발급 |
| `POST` | `/users/token/refresh` | Access Token 재발급 |
| `GET` | `/v1/auth/check` | 현재 인증 상태 확인 |

### 게시글·이미지

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `POST` | `/posts` | 게시글 생성 |
| `GET` | `/posts` | 게시글 목록 조회 |
| `GET` | `/posts/{postId}` | 게시글 상세 조회 |
| `PUT` | `/posts/{postId}` | 게시글 수정 |
| `DELETE` | `/posts/{postId}` | 게시글 삭제 |
| `POST` | `/posts/{postId}/images` | 게시글 다중 이미지 업로드 |
| `DELETE` | `/posts/{postId}/images/{imageId}` | 게시글 이미지 삭제 |

### 검색

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `GET` | `/users/search?keyword={keyword}` | 닉네임 기반 사용자 검색 |
| `GET` | `/posts/search?keyword={keyword}` | 제목·본문 기반 게시글 검색 |
| `GET` | `/posts/search?keyword={keyword}&authorId={id}` | 특정 작성자의 게시글 검색 |

페이지네이션 파라미터는 Spring Data의 `page`, `size` 형식을 사용합니다.

### 친구

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `POST` | `/api/friend-requests` | 친구 신청 |
| `GET` | `/api/friend-requests/received` | 받은 친구 신청 목록 |
| `GET` | `/api/friend-requests/sent` | 보낸 친구 신청 목록 |
| `POST` | `/api/friend-requests/{requestId}/accept` | 친구 신청 수락 |
| `POST` | `/api/friend-requests/{requestId}/reject` | 친구 신청 거절 |
| `GET` | `/api/friends` | 내 친구 목록 |
| `DELETE` | `/api/friends/{friendUserId}` | 친구 관계 삭제 |

## 서버 구조

```text
src/main/java/com/stella/board
├── config
│   ├── QuerydslConfig.java
│   ├── RedisConfig.java
│   ├── S3Config.java
│   ├── SecurityConfig.java
│   └── WebConfig.java
├── friend
│   ├── controller
│   ├── dto
│   ├── event
│   ├── repository
│   └── service
├── global
│   ├── exception
│   └── response
├── post
│   ├── dto
│   ├── exception
│   └── repository
├── postImage
├── search
│   ├── controller
│   ├── dto
│   ├── repository
│   └── service
└── user
    ├── auth
    └── membership
```

Controller는 HTTP 요청과 응답을, Service는 유스케이스와 트랜잭션을, Repository는 JPA·Querydsl·Redis 접근을 담당하도록 분리했습니다. 검색은 게시글 CRUD와 조회 목적이 다르므로 별도 `search` 도메인 아래에서 관리합니다.

## 데이터 모델

```mermaid
erDiagram
    USERS ||--o{ POSTS : writes
    POSTS ||--o{ POST_IMAGE : contains
    USERS ||--o{ FRIEND_APPLYING : sends
    USERS ||--o{ FRIEND_APPLYING : receives
    USERS ||--o{ FRIEND_RELATION : owns
    USERS ||--o{ FRIEND_RELATION : friend
    USERS ||--o{ REFRESH_TOKENS : authenticates

    USERS {
        bigint user_id PK
        varchar email UK
        varchar password
        varchar nickname UK
        varchar profile_image_url
    }
    POSTS {
        bigint post_id PK
        bigint user_id
        varchar title
        varchar summary
        text content
        datetime created_time
        datetime updated_time
    }
    POST_IMAGE {
        bigint post_image_id PK
        bigint post_id FK
        varchar image_key UK
        varchar s3_url
        int sort_order
    }
    FRIEND_APPLYING {
        bigint id PK
        bigint sender_id FK
        bigint receiver_id FK
        varchar status
        datetime requested_at
    }
    FRIEND_RELATION {
        bigint id PK
        bigint owner_id FK
        bigint friend_id FK
        datetime created_at
    }
    REFRESH_TOKENS {
        bigint refresh_token_id PK
        bigint user_id
        varchar token UK
        datetime expires_at
    }
```

친구 관계는 조회 시 매번 양방향 조건을 계산하지 않도록 방향성이 있는 두 행으로 저장합니다. `(owner_id, friend_id)`에는 유니크 제약조건을 적용해 같은 방향의 관계가 중복 생성되지 않게 했습니다.

## 실행 방법

### 요구사항

- JDK 25
- MySQL
- Redis 7+
- AWS S3 Bucket 및 접근 자격 증명

### 환경 변수

프로젝트 루트의 `.env` 또는 실행 환경에 다음 값을 설정합니다.

| 변수 | 설명 | 예시 |
| --- | --- | --- |
| `DB_URL` | MySQL JDBC URL | `jdbc:mysql://localhost:3306/stella` |
| `DB_USERNAME` | MySQL 사용자 | `stella` |
| `REDIS_HOST` | Redis Host | `localhost` |
| `REDIS_PORT` | Redis Port | `6379` |
| `JWT_SECRET` | HS256 서명 키 | 충분히 긴 임의 문자열 |
| `AWS_BUCKET_NAME` | S3 Bucket 이름 | `stella-images` |
| `AWS_ACCESS_KEY_ID` | AWS Access Key | IAM 발급 값 |
| `AWS_SECRET_ACCESS_KEY` | AWS Secret Key | IAM 발급 값 |
| `AWS_REGION` | AWS Region | `ap-northeast-2` |

민감한 값이 담긴 `.env`는 Git에 커밋하지 않습니다.

### Docker Compose 로컬 API 테스트

Compose 구성을 API(DB·Redis·BE), 모니터링(PLG), 부하 테스트(k6)로 나눴습니다. 세 구성은 독립적인 Compose 프로젝트라 서로 `depends_on`으로 시작 순서를 강제하지 않습니다. `board-api` 외부 네트워크만 공유해 모니터링과 k6가 BE에 접속합니다. 이 네트워크는 한 번만 만들어두면 각 프로젝트를 별도로 시작·종료해도 유지됩니다. DB와 Redis 포트는 호스트에 공개하지 않고 API는 `127.0.0.1:8080`에만 공개합니다.

```bash
cp .env.example .env
docker network inspect board-api >/dev/null 2>&1 || docker network create board-api
./gradlew bootJar
docker compose up -d --build --remove-orphans
curl http://localhost:8080/actuator/health
```

모니터링과 k6는 필요할 때만 각각 시작합니다. k6는 시작 전 테스트 사용자·게시글·친구 신청 데이터와 사진 삭제용 S3 이미지를 준비하며, 이 초기화 API 요청은 쓰기/읽기 부하 비율과 부하 측정치에서 제외됩니다.

```bash
# Grafana, Loki, Prometheus, Grafana Alloy, MySQL Exporter
docker compose -f docker-compose.monitoring.yml up -d

# k6 기본 시나리오. 게시글·친구·사진 기능을 총 10 RPS로 측정
docker compose -f docker-compose.k6.yml run --rm k6

# 회원·인증까지 넓게 섞은 API 부하
K6_MODE=all docker compose -f docker-compose.k6.yml run --rm k6

# 다른 API 부하만 측정 (setup 로그인은 토큰 준비용으로 측정 전에 수행)
K6_MODE=api-only docker compose -f docker-compose.k6.yml run --rm k6

# 로그인 API만 10 RPS로 분리 측정
K6_MODE=login-only docker compose -f docker-compose.k6.yml run --rm k6

# 회원가입 1건과 가입 직후 로그인·access JWT 발급 확인
docker compose --env-file .env.k6.signup -f docker-compose.k6.yml run --rm k6
```

기본 `K6_MODE=main`은 게시글 생성·수정·삭제, 친구 신청·수락·거절·취소·삭제, 사진 업로드·삭제를 쓰기 6 RPS로 실행하고, 게시글 목록·단건과 친구 신청·목록·닉네임 단건 조회를 읽기 4 RPS로 실행해 총 10 HTTP 요청/초를 목표로 합니다. 사진 기능은 S3를 사용하므로 유효한 테스트 버킷과 AWS 자격 증명이 필요합니다. `all`은 회원·인증까지 포함하는 더 넓은 API 혼합 부하이며, 쓰기 흐름에 로그인이 포함됩니다. `api-only`는 측정 구간에서 로그인 API를 제외하고, setup에서 인증 토큰을 준비할 때만 로그인합니다. `login-only`는 setup에서 전용 회원만 만든 뒤 로그인만 10 RPS로 발생시킵니다. `K6_MAX_VUS=100`은 최대 VU 수이며 테스트 시작 때 100개를 모두 실행하지 않습니다. 기본 20개 fixture는 30초 실행용입니다. 더 오래 실행할 때는 필요한 fixture 수를 늘려 주세요. 스크립트가 측정 전에 fixture 부족 여부를 확인합니다.

`main`은 사진 API를 활성화하며 `K6_INCLUDE_S3` 값과 무관하게 업로드·삭제를 포함합니다. 테스트 과정에서 S3 객체와 DB 데이터가 남을 수 있으므로 테스트 전용 DB와 버킷을 사용하세요. `all`에서만 `K6_INCLUDE_S3=true`로 사진 API를 추가할 수 있습니다.

`signup-only`는 fixture 계정을 만들지 않고, 설정한 `K6_SIGNUP_RATE`로 신규 가입 후 로그인 응답의 access JWT를 확인합니다. `.env.k6.signup`은 초당 1건, 1초, 최대 2 VU 사전 확인 설정입니다. 가입과 로그인 응답 시간이 도착 간격을 넘더라도 iteration 누락을 줄이기 위해 VU 여유를 둡니다. 성공한 회원은 DB에 남으므로 실제 가입 부하는 `K6_SIGNUP_RATE`와 `K6_DURATION`을 조정해 별도로 올리고 테스트 전용 DB를 사용하세요.

k6가 실제 부하 시나리오의 시작·종료 시각을 UTC와 epoch ms로 자동 기록합니다. 실행이 끝나면 터미널에 Grafana 바로가기 URL이 출력되고 실행별 결과가 저장됩니다. Prometheus는 기본 5초 간격으로 수집합니다. Load Test 대시보드는 API 지연시간, RPS, 5xx, JVM 지표를 보여주며 USE 대시보드는 Tomcat·Spring executor·Hikari 풀을 보여줍니다. **Board MySQL**은 쿼리율·연결·slow query를, **Board Containers**는 EC2 Compose 컨테이너별 CPU·메모리 working set·네트워크·파일시스템 I/O를 보여줍니다. **Board Container Logs**는 backend·MySQL·Redis·MySQL Exporter·cAdvisor 로그를 각 패널에 분리해 보여줍니다. Redis 내부 지표와 호스트 전체 디스크·네트워크는 수집하지 않습니다.

현재 매핑이 있는 게시글, 친구 신청·관계, 사진 업로드·삭제 API를 `main` 시나리오에서 측정합니다. 사진 API는 실제 S3를 사용하므로 `main`에는 유효한 테스트용 AWS 버킷과 자격 증명이 필요합니다. `all`에서는 `.env`의 `K6_INCLUDE_S3=true`로 사진 API를 추가할 수 있습니다. 검색·댓글·좋아요는 현재 코드에 HTTP Controller 매핑이 없어 시나리오에 포함하지 않았습니다. 부하 테스트 데이터와 S3 객체는 자동 삭제하지 않으므로 테스트 전용 DB와 버킷을 사용하세요.

Alloy는 Docker socket에서 컨테이너 stdout/stderr를 그대로 Loki로 전달하며 로그 내용을 SQL로 필터링하지 않습니다. Spring Boot는 기본적으로 시작·경고·오류를 기록하고, 요청 성공마다 업무 로그를 남기지는 않습니다. SQL만 많아 보였던 것은 Hibernate SQL 로그가 `DEBUG`였기 때문이며, 기본은 `WARN`으로 낮췄습니다. 필요하면 `.env`의 `HIBERNATE_SQL_LOG_LEVEL=DEBUG`로 다시 켤 수 있습니다. k6가 출력하는 Grafana 링크는 부하 시간 범위만 선택하므로 앱 시작 로그는 범위 밖일 수 있습니다. 요청별 지연은 로그 대신 Load Test 대시보드의 API별 histogram 지표에서 보는 편이 부하 측정에 적합합니다.

접속 주소는 API `http://localhost:8080`, Grafana `http://localhost:3001` (`admin` / `local-only-grafana-password`), Prometheus `http://localhost:9090`, Loki `http://localhost:3100`, Alloy UI `http://localhost:12345`입니다. MySQL exporter는 `board-api` 네트워크 안에서만 Prometheus에 노출합니다. 시작 시 `mysql-exporter-init` 작업이 `MYSQL_EXPORTER_PASSWORD`로 제한 권한 계정을 생성하거나 갱신하며, 사용자 동시 연결은 3개로 제한합니다. 각 서비스 데이터는 named volume에 저장됩니다. Alloy는 Docker 컨테이너 로그를 읽기 위해 Docker socket을 마운트합니다.

### 맥북에서 EC2 지표 보기

EC2에는 API·MySQL·MySQL Exporter·cAdvisor와 Docker 로그 수집용 Alloy를 두고 Prometheus·Grafana·Loki는 맥북의 `docker-compose.monitoring.local.yml`에서 실행합니다. Exporter와 cAdvisor 포트는 EC2 loopback에만 바인딩하고 SSH 터널로 맥북 Prometheus에 연결합니다. Alloy는 `monitoring=enabled` 라벨이 있는 컨테이너만 수집하고, `container` 및 Compose 서비스 라벨을 붙여 SSH reverse tunnel을 통해 맥북 Loki로 보냅니다. cAdvisor는 컨테이너 CPU·메모리 등 지표를 읽기 위해 호스트 경로를 읽기 전용으로 마운트하며 `privileged`로 실행됩니다. MySQL 포트는 외부에 열지 않습니다. EC2 `.env`의 `MYSQL_EXPORTER_PASSWORD`는 SQL 초기화 스크립트에서 안전하게 처리할 수 있도록 영숫자 값으로 설정합니다. 예를 들면 `openssl rand -hex 24`로 만들 수 있습니다.

```bash
# 필요할 때만 로컬 Grafana 설정 파일을 만들고 비밀번호를 설정
[ -f .env.monitoring ] || cp ops/monitoring/monitoring.env.example .env.monitoring

# 터미널 1. 맥북에서 Prometheus, Grafana, Loki 시작
docker compose --env-file .env.monitoring -f docker-compose.monitoring.local.yml up -d

# 터미널 2. 로컬 Loki를 EC2 Alloy에 연결하고 메트릭 터널 시작
./ops/monitoring/open-ec2-tunnel.sh
```

EC2의 `.env`에는 `MYSQL_EXPORTER_PASSWORD`를 설정해야 합니다. 다음 CD 배포부터 API Compose와 함께 MySQL exporter·cAdvisor·Alloy를 EC2 self-hosted runner에서 실행합니다. 맥북 Prometheus는 SSH 터널을 통해 백엔드 Actuator·MySQL exporter·cAdvisor를 수집합니다. **Board Container Logs**에서는 컨테이너별 로그를 각각의 패널에서 확인할 수 있습니다. 로그를 보려면 로컬 Loki와 SSH 터널이 실행 중이어야 합니다. CD deploy workflow는 main에 반영된 뒤 실행되므로, 아직 배포되지 않은 동안에는 Alloy가 시작되지 않습니다.

k6도 맥북에서 실행할 때는 `.env.k6`의 `K6_BASE_URL=http://host.docker.internal:18080`을 사용합니다. SSH 터널과 로컬 모니터링을 먼저 시작한 뒤 아래처럼 실행합니다. `.env.k6`는 Git에 커밋하지 않습니다.

```bash
docker network inspect board-api >/dev/null 2>&1 || docker network create board-api
docker compose --env-file .env.k6 -f docker-compose.k6.yml run --rm k6
```

각 프로젝트는 별도로 종료합니다.

```bash
docker compose down
docker compose -f docker-compose.monitoring.yml down
```

API와 모니터링은 별도 Compose 프로젝트입니다. API Compose의 `--remove-orphans`는 맥북 모니터링 프로젝트의 컨테이너나 volume을 제거하지 않습니다. Prometheus·Grafana·Loki는 맥북 자원을 쓰고, EC2의 cAdvisor와 MySQL exporter도 일부 자원을 사용하므로 부하 측정값에 영향이 있을 수 있습니다. EC2 용량 한계를 엄밀히 측정할 때는 cAdvisor를 포함한 exporter를 제외하고 별도 모니터링 호스트를 사용하는 편이 정확합니다.

Docker Hub의 BE 이미지를 실행하려면 다음처럼 로컬 빌드를 끕니다.

```bash
BACKEND_IMAGE=jihyeon02/board-backend BACKEND_IMAGE_TAG=latest \
  docker compose up -d --pull always --no-build --remove-orphans
```

로컬 설정을 바꾸려면 `.env.example`을 `.env`로 복사해 값을 수정하면 됩니다. 기본 AWS 값은 앱 시작에만 쓰는 개발용 값이라 S3 이미지 업로드 API에는 실제 AWS 설정이 필요합니다. Compose는 `MYSQL_PASSWORD`를 백엔드의 `DB_PASSWORD`로 전달합니다.

CI 성공 후 Docker Hub에는 백엔드 이미지가 커밋 SHA와 `latest` 태그로 발행됩니다. CD는 Docker가 설치된 EC2의 self-hosted runner에서 체크아웃한 `docker-compose.yml`을 사용해 API와 MySQL exporter를 함께 갱신합니다. Compose 파일을 EC2에 별도로 복사할 필요는 없습니다. 설정에는 `DOCKERHUB_TOKEN` secret과 호스트 `.env` 경로를 담은 `BOARD_DEPLOY_ENV_FILE` variable이 필요합니다. Prometheus·Grafana는 로컬 맥북에서 별도로 실행하고 k6는 CD에서 실행하지 않습니다. FE 저장소의 CD는 FE 이미지만 Docker Hub에 발행합니다.

## 주요 설계와 트러블슈팅

### 1. `Page` 대신 `Slice`를 사용한 검색

검색 화면에는 정확한 전체 개수보다 다음 결과의 존재 여부가 중요하다고 판단했습니다. 요청 크기보다 한 건 더 조회하고, 초과 데이터가 있으면 `hasNext=true`로 반환해 매 요청의 전체 개수 쿼리를 제거했습니다.

### 2. 게시글 목록의 첫 이미지 조회

게시글 목록에서 이미지 한 장을 보여주기 위해 전체 `PostImage` 컬렉션을 초기화하면 N+1 또는 과도한 데이터 조회가 발생할 수 있습니다. 일반 목록에서는 현재 페이지의 게시글 ID를 모아 첫 이미지만 일괄 조회하고, 검색 목록에서는 첫 `sortOrder` 이미지를 Querydsl 조인으로 함께 가져옵니다. 저장된 URL을 응답하므로 조회 시 S3 API도 호출하지 않습니다.

### 3. DB와 S3의 서로 다른 트랜잭션 경계

S3 업로드는 DB 트랜잭션의 롤백 대상이 아닙니다. 따라서 업로드 도중 실패하면 앞서 올라간 객체를 즉시 삭제하고, DB 저장이 롤백되면 트랜잭션 완료 콜백에서 S3 객체를 보상 삭제합니다. 반대로 이미지 삭제는 DB 커밋 이후 S3에서 제거합니다.

### 4. 친구 수락의 일관성과 캐시

친구 신청을 동시에 여러 번 수락하는 상황을 막기 위해 신청 데이터를 비관적 쓰기 잠금으로 조회합니다. 관계 생성과 신청 상태 변경은 한 트랜잭션에서 처리하고, 커밋된 관계가 바뀌면 두 사용자의 Redis 친구 목록 캐시를 함께 무효화합니다.

### 5. 검색 결과의 결정적 정렬

관련도만으로 정렬하면 동일 점수 데이터의 순서가 DB 실행 계획에 따라 달라질 수 있습니다. 사용자 검색에는 `userId`, 게시글 검색에는 `createdTime`과 `postId`를 최종 정렬 키로 적용해 Slice 페이지 이동 중 중복·누락 가능성을 줄였습니다.

## 현재 기술적 제한사항

기능 로드맵과 별개로, 현재 코드에서 우선 보완해야 할 기술 부채입니다.

- 이메일·닉네임 중복확인 API가 실제 DB 중복 조회로 연결되지 않은 임시 구현 상태
- 비밀번호 해시 암호화 적용 필요
- 게시글·회원·검색 API까지 일관된 인증·인가 및 리소스 소유권 검증 확대 필요
- 회원 비활성화·차단, 게시글 소프트 삭제 정책 미적용
- 댓글·좋아요 패키지는 골격만 존재하며 기능은 미구현
- 검색 데이터 증가 후 인덱스와 Full-Text Search 도입 여부 검증

## 프로젝트에서 얻은 점

 개발자로써 어떤 고민을 해야할지 팀원없이 스스로 모든 것을 결정하는 과정에서 많은 실패가 있었습니다. 처음에는 들어본 기술 스택을 넣기 위해 체계없이 설계와 공부를 시작하다가, 다시 되돌아가는 과정을 반복하였습니다. 그러나 그러한 실패 덕분에 하나의 기능을 개발하기 위해서 무리해서 어려운 기술을 넣기보다, "지금 내 코드에서는 어떤 한계점이 존재하길래 해당 기술이 필요한지" 이러한 문제 정의와 해결이 보이는 과정을 거쳐야한다는 것을 깨달았습니다. 앞으로도 개발실력 향상을 위한 개발은 이번 깨달음을 바탕으로 이어질 예정입니다. 
