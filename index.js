const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const axios = require('axios');

const PROJECT_ID = "beykoyistakip";
const API_KEY = "AIzaSyBoLcpcsUaVjz9Z_SNxw9pLv5RrzCvAlTE";
const TASKS_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/tasks?key=${API_KEY}`;
const USERS_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users?key=${API_KEY}`;

const client = new Client({
    authStrategy: new LocalAuth()
});

client.on('qr', (qr) => {
    console.log('Lütfen bu QR kodu telefonunuzdaki WhatsApp ile taratın:');
    qrcode.generate(qr, {small: true});
});

client.on('ready', () => {
    console.log('WhatsApp Bot başarıyla bağlandı ve hazır!');
    startListening();
});

client.initialize();

const seenTaskIds = new Set();

async function startListening() {
    try {
        const res = await axios.get(TASKS_URL);
        if (res.data && res.data.documents) {
            res.data.documents.forEach(doc => {
                const parts = doc.name.split('/');
                seenTaskIds.add(parts[parts.length - 1]);
            });
        }
        console.log(`Hafıza yüklendi. Takip edilen görev sayısı: ${seenTaskIds.size}`);
    } catch (e) {
        console.log("Hafıza yükleme hatası:", e.message);
    }

    setInterval(async () => {
        try {
            const res = await axios.get(TASKS_URL);
            if (res.data && res.data.documents) {
                for (const doc of res.data.documents) {
                    const parts = doc.name.split('/');
                    const docId = parts[parts.length - 1];

                    if (!seenTaskIds.has(docId)) {
                        seenTaskIds.add(docId);
                        const fields = doc.fields || {};
                        const title = fields.title?.stringValue || "İş";
                        const category = fields.category?.stringValue || "Genel";

                        let assignedTo = "Tüm Birimler";
                        if (fields.assignedTo?.arrayValue?.values) {
                            assignedTo = fields.assignedTo.arrayValue.values.map(v => v.stringValue).join(", ");
                        } else if (fields.assignedTo?.stringValue) {
                            assignedTo = fields.assignedTo.stringValue;
                        }

                        console.log(`Yeni İş Tespit Edildi: ${title} -> İlgili: ${assignedTo}`);

                        const assignees = assignedTo.split(",").map(a => a.trim());
                        for (const assignee of assignees) {
                            const phones = await getUserPhones(assignee);
                            for (const phone of phones) {
                                const msg = `🏛️ *Beyköy Belediyesi - Yeni İş Emri*\n\n📌 *Kategori:* ${category}\n📋 *Başlık:* ${title}\n\nLütfen uygulamayı kontrol edin.`;
                                await sendWhatsAppMessage(phone, msg);
                            }
                        }
                    }
                }
            }
        } catch (e) {
            console.log("Kontrol döngüsü hatası:", e.message);
        }
    }, 10000);
}

async function getUserPhones(assignedName) {
    const phones = [];
    try {
        const res = await axios.get(USERS_URL);
        if (res.data && res.data.documents) {
            for (const doc of res.data.documents) {
                const fields = doc.fields || {};
                const name = fields.displayName?.stringValue || "";
                const phone = fields.phone?.stringValue || "";

                if (assignedName.toLowerCase().includes("tüm birimler") && phone) {
                    phones.push(phone);
                } else if (name.toLowerCase().includes(assignedName.toLowerCase()) && phone) {
                    phones.push(phone);
                }
            }
        }
    } catch (e) {
        console.log("Telefon bulma hatası:", e.message);
    }
    return phones;
}

async function sendWhatsAppMessage(phone, message) {
    try {
        let formattedPhone = phone.replace(/[^0-9]/g, '');
        if (!formattedPhone.endsWith('@c.us')) {
            formattedPhone = `${formattedPhone}@c.us`;
        }
        await client.sendMessage(formattedPhone, message);
        console.log(`Mesaj gönderildi -> ${phone}`);
    } catch (e) {
        console.log(`Mesaj gönderme hatası (${phone}):`, e.message);
    }
}
