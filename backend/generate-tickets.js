// backend/generate-tickets.js
const mysql = require('mysql2/promise');
const QRCode = require('qrcode');
const crypto = require('crypto');

// Configuration MySQL (WAMP)
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'concert_tickets'
};

// NOMENCLATURE KARAOKE GOSPEL
// Format: KG-[CATEGORIE]-[NUMERO]
// Exemples: KG-VIP-001, KG-GOLD-045, KG-STD-150

// Fonction pour générer la nomenclature du ticket
function genererNomenclature(index, category) {
  let prefix;
  let numero;
  
  switch(category) {
    case 'VIP':
      prefix = 'KG-VIP';
      numero = String(index + 1).padStart(3, '0'); // 001-060
      break;
    case 'Gold':
      prefix = 'KG-GOLD';
      // Les Gold commencent après les VIP (60)
      numero = String(index - 59).padStart(3, '0'); // 001-100
      break;
    case 'Standard':
      prefix = 'KG-STD';
      // Les Standard commencent après Gold (160)
      numero = String(index - 159).padStart(3, '0'); // 001-150
      break;
  }
  
  return `${prefix}-${numero}`;
}

// Fonction pour générer un numéro de siège
function genererSiege(index) {
  // Rangées A-Z puis AA-AZ
  const rangees = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 
    'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T',
    'AA', 'AB', 'AC', 'AD', 'AE'
  ];
  
  const rangee = rangees[Math.floor(index / 20)];
  const numero = (index % 20) + 1;
  return `${rangee}${numero}`;
}

// Fonction pour générer une catégorie
function genererCategorie(index) {
  if (index < 60) return 'VIP';        // 60 VIP (KG-VIP-001 à KG-VIP-060)
  if (index < 160) return 'Gold';      // 100 Gold (KG-GOLD-001 à KG-GOLD-100)
  return 'Standard';                   // 150 Standard (KG-STD-001 à KG-STD-150)
}

// Fonction principale pour générer les tickets
async function genererTickets() {
  let connection;
  
  try {
    console.log('🔌 Connexion à MySQL...');
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ Connecté à la base de données\n');

    console.log('🎤 KARAOKE GOSPEL - Génération de 310 tickets...\n');
    
    let ticketsCreated = 0;
    const totalTickets = 310;
    const batchSize = 50; // Insérer par lots de 50
    
    const batches = Math.ceil(totalTickets / batchSize);
    
    for (let batch = 0; batch < batches; batch++) {
      const tickets = [];
      const remainingTickets = totalTickets - (batch * batchSize);
      const currentBatchSize = Math.min(batchSize, remainingTickets);
      
      for (let i = 0; i < currentBatchSize; i++) {
        const index = batch * batchSize + i;
        
        // Générer les données du ticket
        const category = genererCategorie(index);
        const nomenclature = genererNomenclature(index, category);
        const seat = genererSiege(index);
        
        const ticketId = `TKT-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
        const secretKey = crypto.randomBytes(32).toString('hex');
        
        // Générer le QR Code avec la nomenclature
        const qrData = JSON.stringify({
          id: ticketId,
          event: 'KARAOKE GOSPEL',
          ticket: nomenclature,
          seat: seat,
          category: category,
          key: secretKey.substring(0, 16)
        });
        
        const qrCodeDataURL = await QRCode.toDataURL(qrData, {
          width: 300,
          margin: 2,
          color: {
            dark: '#1e3a8a', // Bleu foncé pour KARAOKE GOSPEL
            light: '#FFFFFF'
          }
        });
        
        tickets.push([ticketId, nomenclature, category, seat, qrCodeDataURL, secretKey]);
        
        ticketsCreated++;
        
        // Afficher la progression
        if (ticketsCreated % 31 === 0 || ticketsCreated === totalTickets) {
          console.log(`   ✓ ${ticketsCreated}/${totalTickets} tickets générés... (dernier: ${nomenclature})`);
        }
      }
      
      // Insertion par lot
      const query = 'INSERT INTO tickets (ticket_id, name, category, seat, qr_code, secret_key) VALUES ?';
      await connection.query(query, [tickets]);
      
      // Petite pause pour ne pas surcharger
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log('\n✅ 310 tickets KARAOKE GOSPEL générés avec succès !\n');
    
    // Afficher les statistiques
    const [stats] = await connection.execute(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN category = 'VIP' THEN 1 ELSE 0 END) as vip,
        SUM(CASE WHEN category = 'Gold' THEN 1 ELSE 0 END) as gold,
        SUM(CASE WHEN category = 'Standard' THEN 1 ELSE 0 END) as standard
      FROM tickets
    `);
    
    console.log('📊 STATISTIQUES KARAOKE GOSPEL :');
    console.log('════════════════════════════════════');
    console.log(`   Total tickets : ${stats[0].total}`);
    console.log(`   VIP (KG-VIP)  : ${stats[0].vip} (KG-VIP-001 à KG-VIP-060)`);
    console.log(`   Gold (KG-GOLD): ${stats[0].gold} (KG-GOLD-001 à KG-GOLD-100)`);
    console.log(`   STD (KG-STD)  : ${stats[0].standard} (KG-STD-001 à KG-STD-150)`);
    console.log('════════════════════════════════════\n');
    
    // Afficher quelques exemples
    const [exemples] = await connection.execute(`
      SELECT name, category, seat 
      FROM tickets 
      ORDER BY category, name 
      LIMIT 5
    `);
    
    console.log('📝 EXEMPLES DE NOMENCLATURE :');
    exemples.forEach(ticket => {
      console.log(`   ${ticket.name} - ${ticket.category} - Siège ${ticket.seat}`);
    });
    
    console.log('\n🎉 Terminé ! Les tickets KARAOKE GOSPEL sont prêts.\n');
    
  } catch (error) {
    console.error('❌ Erreur:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// Fonction pour supprimer tous les tickets existants
async function supprimerTousLesTickets() {
  let connection;
  
  try {
    connection = await mysql.createConnection(dbConfig);
    
    const [result] = await connection.execute('SELECT COUNT(*) as count FROM tickets');
    const count = result[0].count;
    
    if (count > 0) {
      console.log(`⚠️  ${count} tickets existants trouvés.`);
      console.log('🗑️  Suppression des anciens tickets...');
      
      await connection.execute('DELETE FROM tickets');
      await connection.execute('DELETE FROM scan_logs');
      
      console.log('✅ Anciens tickets supprimés\n');
    }
    
    await connection.end();
  } catch (error) {
    console.error('❌ Erreur lors de la suppression:', error.message);
    if (connection) await connection.end();
  }
}

// Programme principal
async function main() {
  console.log('\n╔════════════════════════════════════════════╗');
  console.log('║  🎤 GÉNÉRATEUR TICKETS KARAOKE GOSPEL     ║');
  console.log('║  📦 310 tickets avec nomenclature         ║');
  console.log('╚════════════════════════════════════════════╝\n');
  
  // Demander confirmation
  const readline = require('readline').createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  readline.question('⚠️  Voulez-vous SUPPRIMER les tickets existants ? (o/N) : ', async (answer) => {
    if (answer.toLowerCase() === 'o' || answer.toLowerCase() === 'oui') {
      await supprimerTousLesTickets();
    }
    
    readline.close();
    
    console.log('🚀 Démarrage de la génération...\n');
    await genererTickets();
    
    process.exit(0);
  });
}

// Exécuter
main();