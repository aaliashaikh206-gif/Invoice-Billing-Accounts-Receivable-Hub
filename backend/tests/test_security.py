from app.core.security import hash_password, verify_password, token_digest


def test_password_hash_not_plaintext():
    password = 'test-password-123'
    a, b = hash_password(password), hash_password(password)
    assert a != b and a != password
    assert verify_password(password, a)
    assert not verify_password('wrong', a)


def test_token_digest():
    assert len(token_digest('a')) == 64
    assert token_digest('a') != token_digest('b')
