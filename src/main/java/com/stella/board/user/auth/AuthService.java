package com.stella.board.user.auth;

import com.stella.board.user.UserRepository;
import com.stella.board.user.auth.dto.*;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import com.stella.board.user.User;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.validation.annotation.Validated;

import java.time.LocalDateTime;


// 교재에 있는 코드
@Service
@Validated
@RequiredArgsConstructor
public class AuthService {
    private static final String INVALID_CREDENTIALS = "이메일 또는 비밀번호가 올바르지 않습니다.";

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtProvider jwtProvider;
    private final PasswordEncoder passwordEncoder;


    // 로그인
    @Transactional
    public LoginResult login(LoginRequest loginRequest) {
        User user = userRepository.findByEmail(loginRequest.getEmail())
                .orElseThrow(this::invalidCredentials);

        String storedPassword = user.getPassword();
        if (isBcryptHash(storedPassword)) {
            if (!passwordEncoder.matches(loginRequest.getPassword(), storedPassword)) {
                throw invalidCredentials();
            }
        } else if (storedPassword.equals(loginRequest.getPassword())) {
            // Upgrade accounts created before password hashing was enabled.
            user.changePassword(passwordEncoder.encode(loginRequest.getPassword()));
        } else {
            throw invalidCredentials();
        }

        String accessToken = jwtProvider.createAccessToken(
                user.getUser_id(),
                user.getEmail(),
                user.getNickname()
        );

        String refreshToken = jwtProvider.createRefreshToken(user.getUser_id());
        refreshTokenRepository.deleteByUserId(user.getUser_id());
        refreshTokenRepository.save(
                new RefreshToken(
                        refreshToken,
                        user.getUser_id(),
                        LocalDateTime.now().plusDays(14)
                )
        );

        return new LoginResult(
                LoginResponse.of(user, accessToken, jwtProvider.getAccessTokenValidityInMilliseconds()),
                refreshToken
        );
    }

    // 액세스 토큰 재발급
    @Transactional
    public TokenResult refreshAccessToken(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw invalidCredentials();
        }

        RefreshToken saved = refreshTokenRepository.findByToken(refreshToken)
                .orElseThrow(this::invalidCredentials);

        if (saved.isExpired()) {
            throw invalidCredentials();
        }

        User user = userRepository.findById(saved.getUserId())
                .orElseThrow(this::invalidCredentials);

        String newAccessToken = jwtProvider.createAccessToken(
                user.getUser_id(),
                user.getEmail(),
                user.getNickname()
        );

        // Refresh Token 회전 (Rotation)
        String newRefreshToken = jwtProvider.createRefreshToken(user.getUser_id());
        refreshTokenRepository.delete(saved);
        refreshTokenRepository.save(
                new RefreshToken(
                        newRefreshToken,
                        user.getUser_id(),
                        LocalDateTime.now().plusDays(14)
                )
        );

        return new TokenResult(
                new TokenInfo(newAccessToken, jwtProvider.getAccessTokenValidityInMilliseconds()),
                newRefreshToken
        );
    }

    private boolean isBcryptHash(String value) {
        return value.startsWith("$2a$") || value.startsWith("$2b$") || value.startsWith("$2y$");
    }

    private BadCredentialsException invalidCredentials() {
        return new BadCredentialsException(INVALID_CREDENTIALS);
    }

}
