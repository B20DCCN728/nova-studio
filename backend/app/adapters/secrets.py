"""Các kho bí mật: keychain hệ điều hành, biến môi trường/.env (chỉ đọc), bộ nhớ (test)."""

import os
from collections.abc import Mapping
from pathlib import Path

import keyring
import keyring.errors
from dotenv import dotenv_values

from app.ports.secrets import SecretStore, SecretStoreUnavailable

SERVICE = "nova-studio"


class KeyringSecretStore(SecretStore):
    """Windows Credential Manager / macOS Keychain / Secret Service (Linux)."""

    label = "keychain"

    def __init__(self, service: str = SERVICE) -> None:
        self._service = service

    def get(self, name: str) -> str | None:
        try:
            return keyring.get_password(self._service, name)
        except keyring.errors.KeyringError:
            return None

    def set(self, name: str, value: str) -> None:
        try:
            keyring.set_password(self._service, name, value)
        except keyring.errors.KeyringError as error:
            raise SecretStoreUnavailable(
                "Không có keychain trên máy này; dùng file .env"
            ) from error

    def delete(self, name: str) -> None:
        try:
            keyring.delete_password(self._service, name)
        except keyring.errors.PasswordDeleteError:
            pass  # chưa có thì coi như đã xoá
        except keyring.errors.KeyringError as error:
            raise SecretStoreUnavailable("Không có keychain trên máy này") from error


class EnvSecretStore(SecretStore):
    """Đọc `NOVA_KEY_<TÊN>` từ biến môi trường, rồi từ file .env. Chỉ đọc."""

    label = "env"

    def __init__(
        self,
        prefix: str = "NOVA_KEY_",
        environ: Mapping[str, str] | None = None,
        env_file: Path | None = Path(".env"),
    ) -> None:
        self._prefix = prefix
        self._environ = environ if environ is not None else os.environ
        self._file: dict[str, str | None] = (
            dotenv_values(env_file) if env_file is not None and env_file.exists() else {}
        )

    def get(self, name: str) -> str | None:
        var = f"{self._prefix}{name.upper()}"
        value = self._environ.get(var) or self._file.get(var)
        return value or None

    def set(self, name: str, value: str) -> None:
        raise SecretStoreUnavailable("Biến môi trường chỉ đọc; sửa file .env")

    def delete(self, name: str) -> None:
        raise SecretStoreUnavailable("Biến môi trường chỉ đọc; sửa file .env")


class MemorySecretStore(SecretStore):
    label = "memory"

    def __init__(self) -> None:
        self._data: dict[str, str] = {}

    def get(self, name: str) -> str | None:
        return self._data.get(name)

    def set(self, name: str, value: str) -> None:
        self._data[name] = value

    def delete(self, name: str) -> None:
        self._data.pop(name, None)


class ChainedSecretStore(SecretStore):
    """Đọc lần lượt từng kho; ghi/xoá vào kho đầu tiên."""

    def __init__(self, *stores: SecretStore) -> None:
        if not stores:
            raise ValueError("Cần ít nhất một kho")
        self._stores = stores

    def get(self, name: str) -> str | None:
        for store in self._stores:
            value = store.get(name)
            if value:
                return value
        return None

    def set(self, name: str, value: str) -> None:
        self._stores[0].set(name, value)

    def delete(self, name: str) -> None:
        self._stores[0].delete(name)

    def source(self, name: str) -> str | None:
        for store in self._stores:
            if store.get(name):
                return store.label
        return None
