// backend/export-all-tickets.js
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// Configuration MySQL (WAMP)
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'concert_tickets'
};

// Fonction principale
async function exporterTickets() {
  let connection;
  
  try {
    console.log('\n╔════════════════════════════════════════════╗');
    console.log('║  📄 EXPORT TICKETS KARAOKE GOSPEL         ║');
    console.log('╚════════════════════════════════════════════╝\n');
    
    console.log('🔌 Connexion à MySQL...');
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ Connecté\n');
    
    // Récupérer tous les tickets
    console.log('📥 Récupération des tickets...');
    const [tickets] = await connection.execute('SELECT * FROM tickets ORDER BY category, name');
    console.log(`✅ ${tickets.length} tickets récupérés\n`);
    
    // Créer le dossier d'export
    const exportDir = path.join(__dirname, 'tickets_karaoke_gospel');
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir);
    }
    
    console.log('📝 Génération des fichiers HTML...\n');
    
    // Créer un fichier HTML par catégorie
    const categories = [
      { code: 'VIP', nom: 'VIP', couleur: '#9333ea' },
      { code: 'Gold', nom: 'GOLD', couleur: '#f59e0b' },
      { code: 'Standard', nom: 'STANDARD', couleur: '#3b82f6' }
    ];
    
    for (const cat of categories) {
      const ticketsCategorie = tickets.filter(t => t.category === cat.code);
      
      if (ticketsCategorie.length === 0) continue;
      
      let html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>KARAOKE GOSPEL - Tickets ${cat.nom}</title>
  <style>
    @page { size: A4; margin: 15mm; }
    body { 
      font-family: 'Arial', sans-serif; 
      margin: 0;
      background: #f8fafc;
    }
    .header {
      text-align: center;
      background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%);
      color: white;
      padding: 20px;
      margin-bottom: 20px;
      border-radius: 10px;
    }
    .header h1 { margin: 0; font-size: 32px; }
    .header p { margin: 5px 0; font-size: 18px; }
    .ticket-grid { 
      display: grid; 
      grid-template-columns: repeat(2, 1fr); 
      gap: 15px;
      margin-bottom: 20px;
    }
    .ticket { 
      border: 3px solid ${cat.couleur};
      padding: 15px;
      background: white;
      border-radius: 10px;
      page-break-inside: avoid;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .ticket-header {
      background: ${cat.couleur};
      color: white;
      padding: 10px;
      text-align: center;
      border-radius: 5px;
      margin-bottom: 10px;
    }
    .ticket-header h3 { 
      margin: 0; 
      font-size: 18px;
    }
    .ticket-header .code {
      font-size: 20px;
      font-weight: bold;
      margin-top: 5px;
    }
    .qr { 
      text-align: center; 
      margin: 15px 0;
      background: #f1f5f9;
      padding: 10px;
      border-radius: 5px;
    }
    .qr img { 
      width: 140px; 
      height: 140px; 
    }
    .info { 
      font-size: 13px; 
      margin: 8px 0; 
      padding: 5px;
      background: #f8fafc;
      border-radius: 3px;
    }
    .label { 
      font-weight: bold; 
      color: ${cat.couleur};
      display: inline-block;
      width: 80px;
    }
    .footer {
      text-align: center;
      font-size: 11px;
      color: #64748b;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>🎤 KARAOKE GOSPEL 🎵</h1>
    <p>Catégorie ${cat.nom} • ${ticketsCategorie.length} tickets</p>
  </div>
  <div class="ticket-grid">
`;
      
      ticketsCategorie.forEach(ticket => {
        html += `
    <div class="ticket">
      <div class="ticket-header">
        <h3>🎫 KARAOKE GOSPEL</h3>
        <div class="code">${ticket.name}</div>
      </div>
      <div class="qr">
        <img src="${ticket.qr_code}" alt="QR Code" />
      </div>
      <div class="info"><span class="label">Catégorie:</span> ${ticket.category}</div>
      <div class="info"><span class="label">Siège:</span> ${ticket.seat}</div>
      <div class="info"><span class="label">ID Système:</span> <span style="font-size: 10px;">${ticket.ticket_id}</span></div>
      <div class="footer">
        Scanner le QR code à l'entrée • Créé le ${new Date(ticket.created_at).toLocaleDateString('fr-FR')}
      </div>
    </div>
`;
      });
      
      html += `
  </div>
</body>
</html>
`;
      
      const filename = path.join(exportDir, `KARAOKE_GOSPEL_${cat.nom}.html`);
      fs.writeFileSync(filename, html);
      console.log(`   ✓ ${cat.nom.padEnd(10)} : ${ticketsCategorie.length} tickets → KARAOKE_GOSPEL_${cat.nom}.html`);
    }
    
    // Créer un fichier complet avec tous les tickets (format ticket unique par page)
    let htmlComplet = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>KARAOKE GOSPEL - Tous les tickets</title>
  <style>
    @page { size: A5 portrait; margin: 0; }
    body { 
      font-family: Arial, sans-serif; 
      margin: 0;
      padding: 0;
    }
    .ticket { 
      width: 148mm;
      height: 210mm;
      border: 4px solid #1e3a8a;
      padding: 20px;
      background: white;
      box-sizing: border-box;
      page-break-after: always;
      position: relative;
    }
    .ticket-header {
      text-align: center;
      background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%);
      color: white;
      padding: 20px;
      border-radius: 10px;
      margin-bottom: 20px;
    }
    .ticket-header h1 { 
      margin: 0; 
      font-size: 32px;
      text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
    }
    .ticket-code {
      font-size: 28px;
      font-weight: bold;
      text-align: center;
      color: #1e3a8a;
      margin: 20px 0;
      padding: 15px;
      background: #f0f9ff;
      border-radius: 10px;
      border: 2px solid #3b82f6;
    }
    .qr { 
      text-align: center; 
      margin: 30px 0;
      padding: 20px;
      background: #f8fafc;
      border-radius: 10px;
    }
    .qr img { 
      width: 250px; 
      height: 250px; 
    }
    .info { 
      margin: 15px 0; 
      font-size: 18px;
      padding: 10px;
      background: #f8fafc;
      border-radius: 5px;
      border-left: 4px solid #3b82f6;
    }
    .label { 
      font-weight: bold; 
      color: #1e3a8a;
      display: inline-block;
      width: 120px;
    }
    .footer {
      position: absolute;
      bottom: 20px;
      left: 20px;
      right: 20px;
      text-align: center;
      font-size: 12px;
      color: #64748b;
      border-top: 2px solid #e2e8f0;
      padding-top: 15px;
    }
  </style>
</head>
<body>
`;
    
    tickets.forEach(ticket => {
      const catColor = ticket.category === 'VIP' ? '#9333ea' : 
                       ticket.category === 'Gold' ? '#f59e0b' : '#3b82f6';
      
      htmlComplet += `
  <div class="ticket">
    <div class="ticket-header">
      <h1>🎤 KARAOKE GOSPEL 🎵</h1>
    </div>
    <div class="ticket-code" style="border-color: ${catColor}; color: ${catColor};">
      ${ticket.name}
    </div>
    <div class="qr">
      <img src="${ticket.qr_code}" alt="QR Code" />
    </div>
    <div class="info"><span class="label">Catégorie:</span> <strong>${ticket.category}</strong></div>
    <div class="info"><span class="label">Siège:</span> <strong>${ticket.seat}</strong></div>
    <div class="footer">
      Scanner le QR code à l'entrée du concert<br/>
      ID: ${ticket.ticket_id}<br/>
      Créé le: ${new Date(ticket.created_at).toLocaleDateString('fr-FR')}
    </div>
  </div>
`;
    });
    
    htmlComplet += `
</body>
</html>
`;
    
    const filenameComplet = path.join(exportDir, 'KARAOKE_GOSPEL_TOUS_LES_TICKETS.html');
    fs.writeFileSync(filenameComplet, htmlComplet);
    console.log(`   ✓ COMPLET     : ${tickets.length} tickets → KARAOKE_GOSPEL_TOUS_LES_TICKETS.html`);
    
    // Créer un fichier récapitulatif
    let recap = `KARAOKE GOSPEL - RÉCAPITULATIF DES TICKETS
========================================

Total: ${tickets.length} tickets

VIP (60 tickets):
`;
    const vipTickets = tickets.filter(t => t.category === 'VIP');
    vipTickets.forEach(t => {
      recap += `  ${t.name} - Siège ${t.seat}\n`;
    });
    
    recap += `\nGOLD (100 tickets):\n`;
    const goldTickets = tickets.filter(t => t.category === 'Gold');
    goldTickets.forEach(t => {
      recap += `  ${t.name} - Siège ${t.seat}\n`;
    });
    
    recap += `\nSTANDARD (150 tickets):\n`;
    const stdTickets = tickets.filter(t => t.category === 'Standard');
    stdTickets.forEach(t => {
      recap += `  ${t.name} - Siège ${t.seat}\n`;
    });
    
    fs.writeFileSync(path.join(exportDir, 'RECAPITULATIF.txt'), recap);
    console.log(`   ✓ RECAP       : Liste complète → RECAPITULATIF.txt`);
    
    console.log('\n✅ Export terminé !');
    console.log(`📁 Fichiers dans: ${exportDir}\n`);
    console.log('💡 Pour imprimer en PDF:');
    console.log('   1. Ouvrez les fichiers HTML dans Chrome/Edge');
    console.log('   2. Ctrl+P → Enregistrer en PDF');
    console.log('   3. Pour les tickets individuels, utilisez KARAOKE_GOSPEL_TOUS_LES_TICKETS.html\n');
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
  } finally {
    if (connection) await connection.end();
  }
}

exporterTickets();