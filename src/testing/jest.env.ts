/**
 * Окружение тестов engine. Старт мечником (TASK-64) выключен: тесты стрельбы, лута и
 * рейтинга написаны для входа стрелком. Старт с мечами проверяется явной настройкой
 * (participant.startWithSwords) в swords.spec.
 */
process.env.BATTLE_PARTICIPANT_START_WITH_SWORDS = "0";
