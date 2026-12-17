class AuthUser {
  const AuthUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    required this.isActive,
    this.totpEnabled = false,
    this.totpSecret,
  });

  final String id;
  final String name;
  final String email;
  final String role;
  final bool isActive;
  final bool totpEnabled;
  final String? totpSecret;

  bool get isAdmin => role == 'admin';

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: (json['id'] ?? json['_id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      role: (json['role'] ?? 'staff').toString(),
      isActive: json['isActive'] == true,
      totpEnabled: json['totpEnabled'] == true,
      totpSecret: json['totpSecret'] as String?,
    );
  }
}

class TotpSetupInfo {
  const TotpSetupInfo({
    required this.secret,
    required this.otpauthUri,
    required this.issuer,
  });

  final String secret;
  final String otpauthUri;
  final String issuer;

  factory TotpSetupInfo.fromJson(Map<String, dynamic> json) {
    return TotpSetupInfo(
      secret: (json['secret'] ?? '').toString(),
      otpauthUri: (json['otpauthUri'] ?? '').toString(),
      issuer: (json['issuer'] ?? 'AttendSync').toString(),
    );
  }
}

class AuthSession {
  const AuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.user,
  });

  final String accessToken;
  final String refreshToken;
  final AuthUser user;

  factory AuthSession.fromJson(Map<String, dynamic> json) {
    return AuthSession(
      accessToken: (json['accessToken'] ?? '').toString(),
      refreshToken: (json['refreshToken'] ?? '').toString(),
      user: AuthUser.fromJson((json['user'] as Map<String, dynamic>?) ?? {}),
    );
  }
}
