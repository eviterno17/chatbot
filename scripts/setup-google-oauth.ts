/**
 * Script de configuración de Google OAuth2
 *
 * Este script te ayuda a obtener el token de acceso de Google Calendar
 *
 * Uso:
 * 1. Configura GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REDIRECT_URI en .env
 * 2. Ejecuta: ts-node scripts/setup-google-oauth.ts
 * 3. Sigue las instrucciones en la consola
 */

import { google } from 'googleapis';
import readline from 'readline';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const SCOPES = ['https://www.googleapis.com/auth/calendar'];
const TOKEN_PATH = path.join(__dirname, '../token.json');

async function main() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );

  // Verificar si ya existe un token
  if (fs.existsSync(TOKEN_PATH)) {
    console.log('✅ Token ya existe en:', TOKEN_PATH);
    const token = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf-8'));
    oauth2Client.setCredentials(token);

    // Probar el token
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    try {
      const res = await calendar.calendarList.list();
      console.log('✅ Token válido! Calendarios encontrados:');
      res.data.items?.forEach((cal) => {
        console.log(`  - ${cal.summary} (${cal.id})`);
      });
      return;
    } catch (error) {
      console.log('❌ Token inválido o expirado. Generando uno nuevo...');
    }
  }

  // Generar nueva autorización
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
  });

  console.log('\n📋 Instrucciones:');
  console.log('1. Abre esta URL en tu navegador:');
  console.log('\n', authUrl, '\n');
  console.log('2. Autoriza la aplicación');
  console.log('3. Copia el código que recibes\n');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.question('Ingresa el código de autorización: ', async (code) => {
    rl.close();

    try {
      const { tokens } = await oauth2Client.getToken(code);
      oauth2Client.setCredentials(tokens);

      // Guardar token
      fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
      console.log('\n✅ Token guardado en:', TOKEN_PATH);
      console.log('✅ Configuración completada!\n');

      // Probar el token
      const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
      const res = await calendar.calendarList.list();

      console.log('📅 Calendarios disponibles:');
      res.data.items?.forEach((cal) => {
        console.log(`  - ${cal.summary} (${cal.id})`);
      });

      console.log('\n💡 Puedes usar cualquiera de estos IDs en GOOGLE_CALENDAR_ID');

    } catch (error) {
      console.error('❌ Error obteniendo token:', error);
    }
  });
}

main();
