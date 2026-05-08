import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// --- МАРШРУТЫ ДЛЯ ИНТЕГРАЦИЙ (WEBHOOKS) ---

// 1. Вебхук для Instagram (Meta)
// Сюда будут падать все новые сообщения из Директа
app.post('/api/webhooks/instagram', async (req, res) => {
  console.log('Получено сообщение из Instagram:', req.body);
  
  // В будущем: здесь будет логика проверки, добавлен ли пользователь в CRM.
  // Если да - сохраняем сообщение.
  // Если нужна аналитика ИИ - отправляем сообщение в OpenAI сервис.

  res.status(200).send('EVENT_RECEIVED');
});

// Meta требует проверки вебхука при его подключении (GET запрос)
app.get('/api/webhooks/instagram', (req, res) => {
  const VERIFY_TOKEN = process.env.INSTAGRAM_VERIFY_TOKEN;
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('WEBHOOK_VERIFIED');
      res.status(200).send(challenge);
    } else {
      res.sendStatus(403);
    }
  }
});

// 2. Вебхук для ПУМБ
// Сюда ПУМБ будет присылать успешный статус транзакции
app.post('/api/webhooks/pumb', async (req, res) => {
  console.log('Получен статус оплаты от ПУМБ:', req.body);
  
  const { paymentId, status, amount } = req.body; // Пример структуры
  
  if (status === 'SUCCESS') {
    // В будущем: здесь будет код обновления статуса брони в БД
    /*
    await prisma.booking.updateMany({
      where: { paymentId: paymentId },
      data: { prepaidAmount: amount, isFullyPaid: false } // Предоплата 800 * кол-во людей
    });
    */
  }
  
  res.status(200).send('OK');
});

// --- СУЩЕСТВУЮЩИЕ API ДЛЯ CRM ---

// Инициализация маршрутов
app.post('/api/init', async (req, res) => {
  try {
    const count = await prisma.route.count();
    if (count === 0) {
      await prisma.route.createMany({
        data: [
          { name: 'Лісова казка', duration: 2, price: 3500, maxCapacity: 6 },
          { name: 'Північні карпати', duration: 4, price: 4100, maxCapacity: 6 },
          { name: 'Спартанський', duration: 4, price: 4700, maxCapacity: 6 },
        ]
      });
      res.json({ message: 'Маршруты успешно созданы с новыми ценами!' });
    } else {
      res.json({ message: 'Маршруты уже существуют.' });
    }
  } catch (error) {
    res.status(500).json({ error: 'Ошибка инициализации' });
  }
});

// Получить все маршруты
app.get('/api/routes', async (req, res) => {
  try {
    const routes = await prisma.route.findMany();
    res.json(routes);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch routes' });
  }
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
