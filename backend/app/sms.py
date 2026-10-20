"""
Отправка SMS. Провайдер не подключён: в демо код возвращается в ответе API (config.DEMO_AUTH),
а здесь только пишется в лог. Для продакшена — реализовать send() через SMS-шлюз
(например, Mobizon или SMSC.kz) и выключить DEMO_AUTH.
"""
import logging

log = logging.getLogger("genesis.sms")


def send(phone: str, text: str) -> None:
    log.info("SMS to %s: %s", phone, text)
