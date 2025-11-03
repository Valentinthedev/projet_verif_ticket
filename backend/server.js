// backend/server.js
const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const QRCode = require('qrcode');
const crypto = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

// Configuration MySQL (WAMP)
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: '', // Par défaut WAMP n'a pas de mot de passe
  database: 'concert_tickets',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
};

// Pool de connexions MySQL
const pool = mysql.createPool(dbConfig);

// Test de connexion
pool.getConnection()
  .then(connection => {
    console.log('✅ Connecté à MySQL (WAMP)');
    connection.release();
  })
  .catch(err => {
    console.error('❌ Erreur connexion MySQL:', err.message);
    console.log('Vérifiez que WAMP est démarré et que la base de données "concert_tickets" existe');
  });

// ========== ROUTES ==========

// 1. Créer un ticket
app.post('/api/tickets/create', async (req, res) => {
  let connection;
  try {
    const { name, category, seat } = req.body;

    if (!name || !category || !seat) {
      return res.status(400).json({ error: 'Tous les champs sont requis' });
    }

    // Vérifier que la catégorie est valide
    if (!['VIP', 'Gold', 'Standard'].includes(category)) {
      return res.status(400).json({ error: 'Catégorie invalide' });
    }

    // Générer un ID unique et sécurisé
    const ticketId = `TKT-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const secretKey = crypto.randomBytes(32).toString('hex');

    // Générer le QR Code
    const qrData = JSON.stringify({
      id: ticketId,
      key: secretKey.substring(0, 16) // Clé publique partielle
    });
    
    const qrCodeDataURL = await QRCode.toDataURL(qrData, {
      width: 300,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });

    // Insérer dans la base de données
    connection = await pool.getConnection();
    const [result] = await connection.execute(
      'INSERT INTO tickets (ticket_id, name, category, seat, qr_code, secret_key) VALUES (?, ?, ?, ?, ?, ?)',
      [ticketId, name, category, seat, qrCodeDataURL, secretKey]
    );

    // Récupérer le ticket créé
    const [tickets] = await connection.execute(
      'SELECT id, ticket_id, name, category, seat, qr_code, created_at FROM tickets WHERE ticket_id = ?',
      [ticketId]
    );

    res.json({
      success: true,
      ticket: {
        ticketId: tickets[0].ticket_id,
        name: tickets[0].name,
        category: tickets[0].category,
        seat: tickets[0].seat,
        qrCode: tickets[0].qr_code,
        createdAt: tickets[0].created_at
      }
    });

  } catch (error) {
    console.error('Erreur création ticket:', error);
    res.status(500).json({ error: 'Erreur serveur: ' + error.message });
  } finally {
    if (connection) connection.release();
  }
});

// 2. Scanner/Vérifier un ticket
app.post('/api/tickets/scan', async (req, res) => {
  let connection;
  try {
    const { ticketId, key, scannedBy } = req.body;

    if (!ticketId) {
      return res.status(400).json({ 
        valid: false, 
        message: 'ID de ticket manquant' 
      });
    }

    connection = await pool.getConnection();

    // Récupérer le ticket
    const [tickets] = await connection.execute(
      'SELECT * FROM tickets WHERE ticket_id = ?',
      [ticketId]
    );

    if (tickets.length === 0) {
      // Logger la tentative échouée
      await connection.execute(
        'INSERT INTO scan_logs (ticket_id, success, reason, scanned_by) VALUES (?, FALSE, ?, ?)',
        [ticketId, 'NOT_FOUND', scannedBy || 'Unknown']
      );

      return res.json({
        valid: false,
        message: '❌ Ticket invalide ou contrefait',
        reason: 'NOT_FOUND'
      });
    }

    const ticket = tickets[0];

    // Vérification de la clé de sécurité
    if (key && !ticket.secret_key.startsWith(key)) {
      await connection.execute(
        'INSERT INTO scan_logs (ticket_id, success, reason, scanned_by) VALUES (?, FALSE, ?, ?)',
        [ticketId, 'INVALID_KEY', scannedBy || 'Unknown']
      );

      return res.json({
        valid: false,
        message: '❌ Ticket contrefait (clé invalide)',
        reason: 'INVALID_KEY'
      });
    }

    // Vérifier si déjà scanné
    if (ticket.is_scanned) {
      await connection.execute(
        'INSERT INTO scan_logs (ticket_id, success, reason, scanned_by) VALUES (?, FALSE, ?, ?)',
        [ticketId, 'ALREADY_SCANNED', scannedBy || 'Unknown']
      );

      return res.json({
        valid: false,
        message: '❌ Ticket déjà utilisé',
        reason: 'ALREADY_SCANNED',
        ticket: {
          name: ticket.name,
          category: ticket.category,
          seat: ticket.seat,
          scannedAt: ticket.scanned_at
        }
      });
    }

    // Marquer comme scanné
    await connection.execute(
      'UPDATE tickets SET is_scanned = TRUE, scanned_at = NOW(), scanned_by = ? WHERE ticket_id = ?',
      [scannedBy || 'Agent', ticketId]
    );

    // Logger le scan réussi
    await connection.execute(
      'INSERT INTO scan_logs (ticket_id, success, reason, scanned_by) VALUES (?, TRUE, ?, ?)',
      [ticketId, 'SUCCESS', scannedBy || 'Unknown']
    );

    res.json({
      valid: true,
      message: '✅ Ticket valide - Entrée autorisée',
      ticket: {
        name: ticket.name,
        category: ticket.category,
        seat: ticket.seat,
        scannedAt: new Date()
      }
    });

  } catch (error) {
    console.error('Erreur scan ticket:', error);
    res.status(500).json({ error: 'Erreur serveur: ' + error.message });
  } finally {
    if (connection) connection.release();
  }
});

// 3. Récupérer tous les tickets
app.get('/api/tickets', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [tickets] = await connection.execute(
      'SELECT id, ticket_id, name, category, seat, is_scanned, scanned_at, scanned_by, created_at FROM tickets ORDER BY created_at DESC'
    );
    
    res.json({ tickets });
  } catch (error) {
    console.error('Erreur récupération tickets:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 4. Récupérer un ticket spécifique (avec QR code)
app.get('/api/tickets/:ticketId', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [tickets] = await connection.execute(
      'SELECT id, ticket_id, name, category, seat, qr_code, is_scanned, scanned_at, created_at FROM tickets WHERE ticket_id = ?',
      [req.params.ticketId]
    );
    
    if (tickets.length === 0) {
      return res.status(404).json({ error: 'Ticket non trouvé' });
    }

    res.json({ ticket: tickets[0] });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 5. Statistiques en temps réel
app.get('/api/stats', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [stats] = await connection.execute('SELECT * FROM stats_view');
    
    res.json({ stats: stats[0] || {
      total_tickets: 0,
      scanned_tickets: 0,
      remaining_tickets: 0,
      vip_count: 0,
      gold_count: 0,
      standard_count: 0,
      attendance_rate: 0
    }});
  } catch (error) {
    console.error('Erreur stats:', error);
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 6. Historique des scans (audit)
app.get('/api/logs', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [logs] = await connection.execute(
      'SELECT * FROM scan_logs ORDER BY scan_attempt DESC LIMIT 100'
    );
    
    res.json({ logs });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 7. Réinitialiser un ticket (admin)
app.post('/api/tickets/reset/:ticketId', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    
    const [result] = await connection.execute(
      'UPDATE tickets SET is_scanned = FALSE, scanned_at = NULL, scanned_by = NULL WHERE ticket_id = ?',
      [req.params.ticketId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Ticket non trouvé' });
    }

    res.json({ success: true, message: 'Ticket réinitialisé' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 8. Supprimer un ticket (admin)
app.delete('/api/tickets/:ticketId', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    
    await connection.execute('DELETE FROM tickets WHERE ticket_id = ?', [req.params.ticketId]);
    
    res.json({ success: true, message: 'Ticket supprimé' });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 9. Exporter en CSV
app.get('/api/export/csv', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [tickets] = await connection.execute(
      'SELECT * FROM tickets ORDER BY created_at DESC'
    );
    
    let csv = 'ID,Nom,Catégorie,Siège,Scanné,Date Scan,Agent,Créé le\n';
    tickets.forEach(ticket => {
      csv += `${ticket.ticket_id},${ticket.name},${ticket.category},${ticket.seat},`;
      csv += `${ticket.is_scanned ? 'Oui' : 'Non'},`;
      csv += `${ticket.scanned_at ? new Date(ticket.scanned_at).toISOString() : ''},`;
      csv += `${ticket.scanned_by || ''},`;
      csv += `${new Date(ticket.created_at).toISOString()}\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=tickets_export.csv');
    res.send('\ufeff' + csv); // BOM pour Excel
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// 10. Statistiques par catégorie
app.get('/api/stats/category', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [stats] = await connection.execute(`
      SELECT 
        category,
        COUNT(*) as total,
        SUM(CASE WHEN is_scanned = TRUE THEN 1 ELSE 0 END) as scanned,
        COUNT(*) - SUM(CASE WHEN is_scanned = TRUE THEN 1 ELSE 0 END) as remaining
      FROM tickets
      GROUP BY category
    `);
    
    res.json({ stats });
  } catch (error) {
    res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    if (connection) connection.release();
  }
});

// Test de la connexion
app.get('/api/health', async (req, res) => {
  try {
    const connection = await pool.getConnection();
    connection.release();
    res.json({ status: 'OK', database: 'MySQL connecté', server: 'WAMP' });
  } catch (error) {
    res.status(500).json({ status: 'ERROR', message: error.message });
  }
});

// Démarrer le serveur
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║   🎫 Serveur Tickets Concert          ║
║   🚀 Port: ${PORT}                       ║
║   🗄️  Base: MySQL (WAMP)               ║
║   ✅ API prête                         ║
╚════════════════════════════════════════╝
  `);
});