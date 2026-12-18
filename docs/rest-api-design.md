# Board REST API 현재 구현 명세

**기준** 현재 Controller와 DTO의 계약  
**API 버전 접두사** 사용하지 않음  
**로컬 서버** http://localhost:8080

이 문서는 현재 코드에서 실제 노출하는 HTTP API를 정리한다. 문서에 적힌 경로, 요청과 응답은 현재 구현 기준이며 다음 API 변경을 위한 목표안이 아니다. CommentController와 LikeController에는 현재 HTTP 매핑이 없어 이 명세에서 제외했다.

## 공통 사항

- JSON 요청·응답 필드는 현재 DTO에 선언된 이름을 그대로 쓴다. 예를 들어 회원 DTO는 `profile_imageUrl`, 수정 요청은 `profile_image_url`을 사용한다.
- 정상 JSON 본문은 `application/json`, 게시글 이미지 업로드 요청은 `multipart/form-data`다.
- 친구 신청·친구 관계·인증 확인 경로는 Bearer Access Token이 필요하다. 현재 회원과 게시글, 이미지 경로는 Spring Security상 공개되어 있다.
- 인증된 경로에 토큰이 없으면 Security 설정에 의해 401을 반환한다. JWT 필터는 유효하지 않은 Bearer 토큰을 401로 거절한다.
- 오류 본문은 작업별 예시에 기록하지 않았다면 현재 `ErrorResponse` 형태를 사용한다. `errorCode`, `timestamp`, `localMessage` 필드가 있다. HTTP 상태는 코드의 `ErrorCode`에 따라 결정된다.
- 컨트롤러가 반환하지 않는 `Location`, `WWW-Authenticate` 헤더는 현재 계약에 포함하지 않는다.

## 회원

### POST `/users/members` · 회원가입

**인증** 불필요

요청 본문은 `email`, `password`, `nickname`, `profile_imageUrl`이다. 이메일은 필수 이메일 형식, 비밀번호는 8~20자이며 영문·숫자·지정 특수문자를 포함해야 한다. 닉네임은 필수, 최대 10자다.

| HTTP | 응답 |
| --- | --- |
| `201` | 회원 DTO `MembershipDto` |
| `500` | Bean Validation 실패도 현재 일반 예외 처리에 걸려 `ErrorResponse` |
| `500` | DB unique 제약 및 처리되지 않은 오류 |

현재 이메일·닉네임 중복을 명시적으로 변환하는 처리가 없다. 중복 값 충돌은 현재 명세상 안정된 `409`가 아니라 처리되지 않은 예외로 이어질 수 있다.

### GET `/users/members/{userId}` · 회원 조회

**인증** 불필요

| HTTP | 응답 |
| --- | --- |
| `200` | 회원 DTO `MembershipDto` |
| `404` | 회원이 없을 때 현재 `NoSuchElementException` 처리에 따른 `ErrorResponse` |

현재 응답 DTO에는 `userId`, `email`, `nickname`, `profile_imageUrl`이 포함된다.

### PUT `/users/members/{userId}` · 회원 수정

**인증** 불필요

요청 본문은 `nickname`, `profile_image_url`이다. 현재 Service는 `nickname`만 저장하며, 프로필 이미지 변경은 구현되지 않았다. `@Valid`가 없어 수정 요청 필드 검증도 적용되지 않는다.

| HTTP | 응답 |
| --- | --- |
| `200` | 회원 DTO `MembershipDto` |
| `404` | 대상 회원이 없을 때 `ErrorResponse` |

### DELETE `/users/members/{userId}` · 회원 삭제

**인증** 불필요

| HTTP | 응답 |
| --- | --- |
| `200` | 삭제한 `userId` 숫자 |
| `500` | DB 제약 등 처리되지 않은 오류 |

컨트롤러가 삭제한 ID를 반환하므로 현재 응답은 빈 본문인 `204`가 아니다.

## 인증

### POST `/users/login` · 로그인

**인증** 불필요

요청 본문은 `email`, `password`다. 성공 시 `ApiResponse<LoginResponse>`를 반환하고 `refreshToken` 쿠키를 설정한다.

| HTTP | 응답 |
| --- | --- |
| `200` | `{"message":"LOGIN_SUCCESS","data":{"user":...,"token":{"accessToken":"...","expiresIn":300}}}` 및 갱신 토큰 쿠키 |
| `500` | 잘못된 JSON 또는 Bean Validation 요청 오류가 현재 일반 예외 처리에 걸리는 경우 |
| `401` | 이메일 또는 비밀번호가 일치하지 않음 |

쿠키는 `HttpOnly`, `Path=/`, 14일, `SameSite=Strict`, `Secure=false`로 설정된다. 로그인 응답의 `user`는 현재 User 엔티티 직렬화 결과다. 응답 필드가 전용 DTO로 제한되어 있지 않다.

### POST `/users/token/refresh` · Access Token 갱신

**인증** refreshToken 쿠키

요청 본문 없이 쿠키의 `refreshToken`을 보낸다. 성공 시 Access Token을 응답하고, 서버가 토큰을 회전한 경우 새 refresh 쿠키를 설정한다.

| HTTP | 응답 |
| --- | --- |
| `200` | `ApiResponse<TokenInfo>` |
| `401` | 쿠키가 없거나 갱신할 수 없는 토큰 |
| `500` | 그 밖의 처리되지 않은 오류 |

현재 로그인 쿠키는 `SameSite=Strict`, 갱신 회전 쿠키는 `SameSite=Lax`여서 속성이 일치하지 않는다.

### GET `/auth/check` · 현재 인증 사용자 확인

**인증** Bearer Access Token

| HTTP | 응답 |
| --- | --- |
| `200` | `ApiResponse<AuthCheckResponse>` |
| `401` | 인증되지 않았거나 유효하지 않은 Bearer Token |
| `400` | 토큰 사용자는 유효하지만 DB에서 해당 회원을 찾지 못해 현재 `IllegalArgumentException` 처리되는 경우 |

`AuthCheckResponse`는 `userId`, `email`, `nickname`, `profileImageUrl`을 가진다.

## 게시글

### POST `/posts` · 게시글 생성

**인증** 불필요

요청 본문은 `userId`, `title`, `summary`, `content`다. `userId`, 제목, 본문은 필수이며 제목 최대 200자, 요약 최대 500자다.

| HTTP | 응답 |
| --- | --- |
| `201` | `PostResponseDto` |
| `500` | DTO 검증 실패 시 현재 일반 예외 처리 |
| `500` | 요청한 작성자 ID가 없거나 그 밖의 처리되지 않은 오류 |

### GET `/posts?page={page}&size={size}&sort={field,direction}` · 게시글 목록

**인증** 불필요

Spring Data `Pageable`을 받는다. 기본 페이지 크기는 5다. 조회는 작성 시각과 게시글 ID 내림차순 정렬을 사용한다.

| HTTP | 응답 |
| --- | --- |
| `200` | Spring Data `Slice<PostListResponseDto>` 직렬화 결과 |
| `400` | 유효하지 않은 Pageable 요청을 처리하지 못한 경우 |

기본 크기 5 외에 페이지·크기 제한은 컨트롤러에 선언되어 있지 않다.

### GET `/posts/{postId}` · 게시글 상세 조회

**인증** 불필요

| HTTP | 응답 |
| --- | --- |
| `200` | `PostResponseDto` |
| `400` | 게시글이 없을 때 현재 Service가 `IllegalArgumentException`을 던져 `BAD_REQUEST`로 변환 |
| `500` | 그 밖의 처리되지 않은 오류 |

현재 미존재 게시글도 `404`가 아니라 `400`으로 응답한다.

### PUT `/posts/{postId}` · 게시글 수정

**인증** 불필요

요청 본문은 생성과 같은 `PostRequestDto`다. 따라서 본문에 `userId`를 포함해야 한다. Service는 제목·요약·본문만 변경하고 작성자 ID는 권한 검증에 사용하지 않는다.

| HTTP | 응답 |
| --- | --- |
| `200` | 수정된 `PostResponseDto` |
| `400` | 게시글 미존재 시 `ErrorResponse` |
| `500` | Bean Validation 실패 시 현재 일반 예외 처리 |
| `500` | 그 밖의 처리되지 않은 오류 |

### DELETE `/posts/{postId}` · 게시글 삭제

**인증** 불필요

| HTTP | 응답 |
| --- | --- |
| `200` | 빈 응답 본문 |
| `400` | 게시글 미존재 시 `ErrorResponse` |
| `500` | 그 밖의 처리되지 않은 오류 |

컨트롤러 메서드가 `void`를 반환하고 상태 코드를 바꾸지 않아 현재 성공 상태는 `200`이다.

## 게시글 이미지

### POST `/posts/{postId}/images` · 이미지 업로드

**인증** 불필요

요청은 `multipart/form-data`, 파일 파트 이름은 `files`다. 파일 1~30개, 파일당 20 MiB 이하, JPEG·PNG·GIF·WebP만 허용된다.

| HTTP | 응답 |
| --- | --- |
| `201` | `PostImageResponse[]` |
| `400` | 파일 개수·형식·빈 파일 검증 실패, `ErrorResponse` |
| `404` | 이미지 또는 게시글 미존재로 처리되는 경우 `ErrorResponse` |
| `500` | S3 업로드 실패 또는 그 밖의 처리되지 않은 오류 |

### DELETE `/posts/{postId}/images/{imageId}` · 이미지 삭제

**인증** 불필요

| HTTP | 응답 |
| --- | --- |
| `204` | 본문 없음 |
| `404` | 이미지가 없거나 해당 게시글에 속하지 않을 때 `ErrorResponse` |
| `500` | 그 밖의 처리되지 않은 오류 |

## 친구 신청

아래 경로들은 `SecurityConfig`에서 인증 대상이며, JWT Access Token이 필요하다. 친구 신청 목록에는 현재 로그인 사용자에게 들어온 대기 중 요청만 나온다.

### POST `/friend-requests/{receiverId}` · 친구 신청

**인증** Bearer Access Token

현재 사용자를 발신자로, 경로 ID를 수신자로 사용한다.

| HTTP | 응답 |
| --- | --- |
| `201` | 본문 없음 |
| `400` | 자기 자신에게 신청하는 경우 `ErrorResponse` |
| `500` | 이미 친구이거나 대기 요청이 중복되는 경우 현재 `IllegalStateException`이 처리되지 않아 `500 INTERNAL_SERVER_ERROR` |
| `401` | 인증 실패 |

### GET `/friend-requests` · 받은 대기 요청 목록

**인증** Bearer Access Token

| HTTP | 응답 |
| --- | --- |
| `200` | `FriendApplyingUserDto[]` |
| `401` | 인증 실패 |

응답 필드는 `requestId`, `senderId`, `senderNickname`, `senderProfileUrl`, `requestedAt`, `status`다.

### POST `/friend-requests/{requestId}/permission` · 요청 수락

**인증** Bearer Access Token · 현재 사용자는 수신자

| HTTP | 응답 |
| --- | --- |
| `200` | 갱신된 `FriendApplyingUserDto` |
| `400` | 요청 ID를 찾을 수 없을 때 현재 `IllegalArgumentException` 처리 |
| `500` | 대기 상태가 아니거나 이미 친구인 경우 현재 `IllegalStateException` 처리 |
| `401` | 인증 실패 |

### POST `/friend-requests/{requestId}/rejection` · 요청 거절

**인증** Bearer Access Token · 현재 사용자는 수신자

| HTTP | 응답 |
| --- | --- |
| `200` | 갱신된 `FriendApplyingUserDto` |
| `400` | 요청 ID를 찾을 수 없을 때 현재 `IllegalArgumentException` 처리 |
| `500` | 요청이 대기 상태가 아닐 때 현재 `IllegalStateException` 처리 |
| `401` | 인증 실패 |

### DELETE `/friend-requests/{receiverId}` · 보낸 신청 취소

**인증** Bearer Access Token · 현재 사용자는 발신자

| HTTP | 응답 |
| --- | --- |
| `204` | 본문 없음 |
| `500` | 대기 중인 신청을 찾지 못하면 현재 `IllegalStateException` 처리 |
| `401` | 인증 실패 |

## 친구 관계

### GET `/friend-relations` · 내 친구 목록

**인증** Bearer Access Token

| HTTP | 응답 |
| --- | --- |
| `200` | `FriendListDto` |
| `401` | 인증 실패 |

현재 `FriendListDto`는 `ownerId`, `friends`를 가지며 친구 항목은 `friendId`, `nickName`, `profileUrl`이다.

### DELETE `/friend-relations/{friendUserId}` · 친구 삭제

**인증** Bearer Access Token

| HTTP | 응답 |
| --- | --- |
| `200` | 삭제된 친구 `FriendDto` |
| `500` | 현재 사용자-친구 관계를 찾지 못하면 현재 `IllegalStateException`이 처리되지 않아 `500 ErrorResponse` |
| `401` | 인증 실패 |

## 현재 API 경로 요약

| Method | 경로 | 인증 |
| --- | --- | --- |
| POST | `/users/members` | 불필요 |
| GET | `/users/members/{userId}` | 불필요 |
| PUT | `/users/members/{userId}` | 불필요 |
| DELETE | `/users/members/{userId}` | 불필요 |
| POST | `/users/login` | 불필요 |
| POST | `/users/token/refresh` | refreshToken 쿠키 |
| GET | `/auth/check` | Bearer |
| POST | `/posts` | 불필요 |
| GET | `/posts` | 불필요 |
| GET | `/posts/{postId}` | 불필요 |
| PUT | `/posts/{postId}` | 불필요 |
| DELETE | `/posts/{postId}` | 불필요 |
| POST | `/posts/{postId}/images` | 불필요 |
| DELETE | `/posts/{postId}/images/{imageId}` | 불필요 |
| POST | `/friend-requests/{receiverId}` | Bearer |
| GET | `/friend-requests` | Bearer |
| POST | `/friend-requests/{requestId}/permission` | Bearer |
| POST | `/friend-requests/{requestId}/rejection` | Bearer |
| DELETE | `/friend-requests/{receiverId}` | Bearer |
| GET | `/friend-relations` | Bearer |
| DELETE | `/friend-relations/{friendUserId}` | Bearer |

## 명세 템플릿

다음 API를 문서에 추가할 때 성공·실패 조건별로 행을 추가한다. 한 상태 코드에서도 클라이언트가 구분해야 할 오류는 별도 행과 오류 코드로 기록한다.

### METHOD `/resource/{resourceId}` · 작업 설명

**인증** 불필요, Bearer, 쿠키 등  
**요청** 경로·쿼리·헤더·본문, 필수 여부와 제약

| HTTP | 발생 조건 | 응답 본문 / 스키마 | 응답 헤더 |
| --- | --- | --- | --- |
| `200` | 성공 조건 | `ResponseDto` | 필요 시 기록 |
| `400` | 입력 검증 실패 | `ErrorResponse` | — |
| `404` | 리소스 없음 | `ErrorResponse` | — |
| `409` | 업무 상태 충돌 A | `ErrorResponse` / 오류 코드 | — |
| `409` | 업무 상태 충돌 B | `ErrorResponse` / 오류 코드 | — |
