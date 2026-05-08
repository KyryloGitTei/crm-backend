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
  // Instagram webhook payload is in req.body.entry
  try {
    const body = req.body;
    if (body.object === 'instagram') {
      for (const entry of body.entry) {
        if (entry.messaging) {
          for (const event of entry.messaging) {
            const senderId = event.sender.id;
            const text = event.message?.text;

            if (senderId && text) {
              console.log(`Instagram message from ${senderId}: ${text}`);
              
              // Find or create client
              let client = await prisma.client.findUnique({ where: { igSenderId: senderId } });
              if (!client) {
                // Fetch user info from Graph API in future, for now generic name
                client = await prisma.client.create({
                  data: {
                    name: `Insta User ${senderId.slice(-4)}`,
                    contact: 'Instagram',
                    source: 'IG',
                    stage: 'Новый',
                    igSenderId: senderId
                  }
                });
              }

              // Save message
              await prisma.message.create({
                data: {
                  clientId: client.id,
                  text: text,
                  sender: 'user'
                }
              });
            }
          }
        }
      }
    }
  } catch (error) {
    console.error('Webhook processing error', error);
  }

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
});

// Получить всех лидов (клиентов)
app.get('/api/clients', async (req, res) => {
  try {
    const clients = await prisma.client.findMany({
      include: {
        messages: { orderBy: { createdAt: 'desc' }, take: 1 }
      },
      orderBy: { updatedAt: 'desc' }
    });
    res.json(clients);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

// Обновить этап лида (перетаскивание в Канбан)
app.put('/api/clients/:id/stage', async (req, res) => {
  const { id } = req.params;
  const { stage } = req.body;
  try {
    const updated = await prisma.client.update({
      where: { id },
      data: { stage }
    });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update client stage' });
  }
});

// Получить сообщения для конкретного лида
app.get('/api/clients/:id/messages', async (req, res) => {
  const { id } = req.params;
  try {
    const messages = await prisma.message.findMany({
      where: { clientId: id },
      orderBy: { createdAt: 'asc' }
    });
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Отправка сообщения (сохранение в БД как ответ админа)
app.post('/api/clients/:id/messages', async (req, res) => {
  const { id } = req.params;
  const { text } = req.body;
  try {
    const message = await prisma.message.create({
      data: {
        clientId: id,
        text,
        sender: 'admin'
      }
    });
    res.json(message);
  } catch (error) {
    res.status(500).json({ error: 'Failed to send message' });
  }
});

app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port}`);
});
