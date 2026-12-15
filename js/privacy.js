// Datenschutzerklärung (Art. 13 DSGVO), ohne Anmeldung erreichbar.
import { OPERATOR, DATA_REGION } from './config.js';
import { icon } from './icons.js';
import { esc } from './util.js';

export const hasOperator = () => !!(OPERATOR.name && OPERATOR.email);

export function renderPrivacy(app) {
  const op = hasOperator()
    ? `${esc(OPERATOR.name)}<br>${OPERATOR.address ? esc(OPERATOR.address) + '<br>' : ''}E-Mail: <a href="mailto:${esc(OPERATOR.email)}">${esc(OPERATOR.email)}</a>`
    : '<span class="missing">Name und Kontakt des Betreibers sind noch nicht eingetragen.</span>';
  const region = DATA_REGION ? esc(DATA_REGION) : '<span class="missing">Serverstandort noch nicht eingetragen</span>';

  app.innerHTML = `
    <article class="legal">
      <a class="back" href="#/" id="pback">${icon('back')} Zurück</a>
      <span class="legal-ico">${icon('shield')}</span>
      <h1>Datenschutzerklärung</h1>
      <p class="lead">Kurz gesagt: Diese App speichert nur, was zum Lernen und für die Lernkontrolle durch die Eltern nötig ist. Keine Werbung, kein Tracking, keine Weitergabe an Dritte zu eigenen Zwecken.</p>

      <h2>1. Verantwortlicher</h2>
      <p>${op}</p>

      <h2>2. Welche Daten verarbeitet werden</h2>
      <ul>
        <li><strong>Konto:</strong> E-Mail-Adresse und Passwort. Das Passwort wird nur verschlüsselt (als Hash) gespeichert und ist für niemanden lesbar.</li>
        <li><strong>Lerninhalte:</strong> die von den Eltern angelegten Bereiche (mit optionalem Testtermin) und Vokabeln.</li>
        <li><strong>Lernergebnisse:</strong> pro Antwort das Wort, richtig oder falsch, die Lernart, die eingegebene Antwort und der Zeitpunkt; pro Lerneinheit Beginn, Ende und Anzahl richtiger und falscher Antworten.</li>
        <li><strong>Einstellungen:</strong> optional der Vorname des Kindes (nur für die Begrüßung) und die Tippfehler-Einstellung.</li>
        <li><strong>Technische Daten:</strong> Beim Aufruf verarbeiten die Server-Anbieter (siehe Nr. 4) zwangsläufig die IP-Adresse und Zeitpunkt des Zugriffs in Protokolldateien.</li>
      </ul>

      <h2>3. Zwecke und Rechtsgrundlagen</h2>
      <ul>
        <li>Bereitstellung der Lern-App und der Konten: Art. 6 Abs. 1 lit. b DSGVO (Nutzungsverhältnis).</li>
        <li>Lernkontrolle durch die Eltern (Übersicht über Lernzeiten und Fehler): Art. 6 Abs. 1 lit. b und f DSGVO; das berechtigte Interesse ist die Unterstützung des Kindes beim Lernen durch die Erziehungsberechtigten.</li>
        <li>Sicherer Betrieb (Protokolldaten): Art. 6 Abs. 1 lit. f DSGVO.</li>
      </ul>
      <p>Konten für Kinder werden ausschließlich von deren Erziehungsberechtigten angelegt und verwaltet. Kinderkonten können nur lernen; sie können keine Inhalte ändern oder löschen.</p>

      <h2>4. Empfänger und Auftragsverarbeiter</h2>
      <ul>
        <li><strong>Supabase Inc.</strong> (Datenbank und Anmeldung). Serverstandort: ${region}. Die Verarbeitung erfolgt auf Grundlage eines Auftragsverarbeitungsvertrags nach Art. 28 DSGVO; soweit Daten in Drittländer übermittelt werden können, sind diese über EU-Standardvertragsklauseln abgesichert.</li>
        <li><strong>GitHub Inc.</strong> (Bereitstellung der App-Dateien über GitHub Pages). Dabei werden IP-Adresse und technische Zugriffsdaten verarbeitet; Übermittlungen in die USA erfolgen auf Grundlage des EU-US Data Privacy Framework bzw. von EU-Standardvertragsklauseln.</li>
      </ul>
      <p>Schriften und Programmbibliotheken werden nicht von fremden Servern nachgeladen. Es gibt keine Analyse- oder Werbedienste.</p>

      <h2>5. Speicherung auf dem Gerät</h2>
      <p>Die App speichert im Browser-Speicher (Local Storage) Ihres Geräts die Anmeldung, einen Zwischenspeicher der Lerndaten für die Nutzung ohne Internet und Bedienungs­einstellungen wie Töne und Lernrichtung. Das ist für die Funktion der App unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG); Cookies werden nicht verwendet. Beim Abmelden werden diese Daten vom Gerät entfernt.</p>

      <h2>6. Vorlesefunktion</h2>
      <p>Wer auf das Lautsprecher-Symbol tippt, lässt das Wort von der Sprachausgabe des Geräts vorlesen. Je nach Gerät und Einstellungen kann der Hersteller (z. B. Apple oder Google) dafür einen eigenen Sprachdienst nutzen. Ohne Antippen wird nichts vorgelesen.</p>

      <h2>7. Speicherdauer</h2>
      <p>Die Daten werden gespeichert, bis die Eltern sie in der App löschen oder die Löschung des Kontos verlangen. Protokolldaten der Server-Anbieter werden von diesen nach kurzer Zeit automatisch gelöscht.</p>

      <h2>8. Ihre Rechte</h2>
      <p>Sie haben das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21 DSGVO). Im Elternbereich unter <em>Einstellungen</em> können Sie alle Daten selbst herunterladen und löschen. Für die Löschung der Konten wenden Sie sich an den Verantwortlichen (Nr. 1).</p>
      <p>Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, insbesondere in dem Bundesland, in dem Sie wohnen.</p>

      <h2>9. Sicherheit</h2>
      <p>Alle Verbindungen sind verschlüsselt (HTTPS). Jede Familie sieht ausschließlich ihre eigenen Daten; das erzwingt die Datenbank selbst über Zugriffsregeln.</p>

      <p class="muted small">Stand: Dezember 2026</p>
    </article>`;
  app.querySelector('#pback').addEventListener('click', e => {
    if (history.length > 1) { e.preventDefault(); history.back(); }
  });
}
