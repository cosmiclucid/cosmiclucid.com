const rows = [
 ['Anmelden oder Konto erstellen','Sign in or create account','Iniciar sesión o registrarse','Войти или зарегистрироваться'],
 ['Melde dich an, um mit deinem Profil beizutreten.','Sign in to join with your profile.','Inicia sesión para unirte con tu perfil.','Войдите, чтобы присоединиться со своим профилем.'],
 ['Raum starten','Start room','Abrir sala','Открыть комнату'],
 ['Bis zu 8 Personen mit Einladung. Beim Start werden Kamera und Mikrofon aktiviert.','Up to 8 people by invitation. Starting the room turns on your camera and microphone.','Hasta 8 personas con invitación. Al abrir la sala se activan la cámara y el micrófono.','До 8 участников по приглашению. При открытии включатся камера и микрофон.'],
 ['Dein Raum','Your room','Tu sala','Ваша комната'],
 ['Melde dich mit deinem Gastgeberkonto an.','Sign in with your host account.','Inicia sesión con tu cuenta de anfitrión.','Войдите в аккаунт организатора.'],
 ['Raumzugang nicht verfügbar. Öffne deinen Raum erneut.','Room access unavailable. Open your room again.','Acceso no disponible. Vuelve a abrir la sala.','Комната недоступна. Откройте её снова.'],
 ['Kamerawechsel fehlgeschlagen.','Could not switch cameras.','No se pudo cambiar de cámara.','Не удалось сменить камеру.'],
 ['Warte auf Gäste …','Waiting for guests …','Esperando a los invitados …','Ожидание гостей …'],
 ['Nachricht nicht an alle gesendet.','Message did not reach everyone.','El mensaje no llegó a todos.','Сообщение доставлено не всем.'],
 ['Gruppenanruf · bis zu 8 Personen','Group call · up to 8 people','Llamada grupal · hasta 8 personas','Групповой звонок · до 8 человек'],
 ['Gruppenanruf · Bis zu 8 Personen sehen und hören dich. Alle im Anruf empfangen Chat und Dateien.','Group call · Up to 8 people can see and hear you. Everyone in the call receives messages and files.','Llamada grupal · Hasta 8 personas pueden verte y oírte. Todos reciben mensajes y archivos.','Групповой звонок · До 8 участников. Все видят и слышат тебя и получают сообщения и файлы.'],
 ['Chat für alle im Anruf · kein gespeicherter Verlauf','Everyone in this call · chat clears when you leave','Chat para todos · se borra al salir','Общий чат · очищается при выходе'],
 ['Ton aktivieren','Enable audio','Activar sonido','Включить звук'],
 ['Gruppenanrufe sind noch nicht verfügbar.','Group calls are not available yet.','Las llamadas grupales aún no están disponibles.','Групповые звонки пока недоступны.'],
 ['Teste Kamera und Mikrofon. Nur du siehst die Vorschau.','Test your camera and microphone. Only you can see the preview.','Prueba tu cámara y micrófono. Solo tú verás la vista previa.','Проверь камеру и микрофон. Предпросмотр виден только тебе.'],
 ['Louis ist offline','Louis is offline','Louis no está conectado','Луис не в сети'],
 ['Warte auf Louis …','Waiting for Louis …','Esperando a Louis …','Ожидание Луиса …'],
 ['Louis ist bereit','Louis is ready','Louis está listo','Луис готов'],
 ['Gespräch beitreten','Join Call','Unirme','Войти'],
 ['Später','Later','Más tarde','Позже'],
 ['Gast','Guest','Invitado','Гость'],
 ['Einlassen','Admit','Admitir','Впустить'],
 ['Nur du siehst deine Vorschau.','Only you can see your preview.','Solo tú puedes ver tu vista previa.','Предпросмотр виден только вам.'],
 ['Vorschau starten','Start Preview','Iniciar vista previa','Начать предпросмотр'],
 ['← Zum Planeten','← Back to planet','← Volver al planeta','← К планете'],
 ['Status wird geladen …','Checking status …','Consultando estado …','Проверка статуса …'],
 ['Dein Gespräch mit Louis','Your call with Louis','Tu llamada con Louis','Твой разговор с Луисом'],
 ['Hier treffen wir uns zu zweit. Mit deinem persönlichen Einladungslink kommst du direkt ins Gespräch.','Open your personal invitation link to join the private call.','Abre tu invitación para entrar en la llamada privada.','Открой личное приглашение для входа в разговор.'],
 ['Termin anfragen','Request a Meeting','Solicitar cita','Запросить встречу'],
 ['Deine Einladung ist bereit. Kamera und Mikrofon werden beim Beitreten aktiviert.','Your camera and microphone will start when you join.','La cámara y el micrófono se activarán al entrar.','Камера и микрофон включатся при входе.'],
 ['Öffne deinen Raum und kopiere den persönlichen Link für deinen Gast.','Open your room to invite a guest.','Abre tu sala para invitar a alguien.','Открой комнату, чтобы пригласить гостя.'],
 ['Mit Kamera und Mikrofon beitreten','Join with camera and microphone','Entrar con cámara y micrófono','Войти с камерой и микрофоном'],
 ['Raum mit Kamera und Mikrofon öffnen','Start call with camera and microphone','Abrir sala con cámara y micrófono','Открыть комнату с камерой и микрофоном'],
 ['Warte auf dein Gegenüber …','Waiting for the other person …','Esperando a la otra persona …','Ожидание собеседника …'],
 ['Person einladen','Invite someone','Invitar','Пригласить'],
 ['Gastlink · eine Stunde gültig','Guest link · valid for one hour','Enlace válido una hora','Ссылка действует один час'],
 ['Link kopieren','Copy link','Copiar enlace','Копировать ссылку'],
 ['Einladung teilen','Share invitation','Compartir invitación','Поделиться приглашением'],
 ['Dieser lokale Link funktioniert nur auf diesem Gerät.','This local link only works on this device.','Este enlace solo funciona en este dispositivo.','Ссылка работает только на этом устройстве.'],
 ['Strand','Beach','Playa','Пляж'],
 ['Weichzeichnen','Blur','Desenfoque','Размытие'],
 ['Privater Chat · Verlauf endet mit dem Gespräch','Private chat · cleared when the call ends','Chat privado · se borra al salir','Чат очищается после звонка'],
 ['Senden','Send','Enviar','Отправить'],
 ['Datei teilen · bis 5 MB','Share a file · up to 5 MB','Enviar archivo · máximo 5 MB','Файл до 5 МБ'],
 ['Du','You','Tú','Ты'],['Gegenüber','Guest','Invitado','Собеседник'],
 ['Kamerahintergrund','Camera background','Fondo','Фон'],
 ['Anrufsteuerung','Call controls','Controles','Управление'],
 ['Mikrofon','Microphone','Micrófono','Микрофон'],['Kamera','Camera','Cámara','Камера'],
 ['Vollbild','Full screen','Pantalla completa','Во весь экран'],['Verkleinern','Exit full screen','Salir de pantalla completa','Свернуть'],
 ['Gespräch verlassen','Leave call','Salir','Выйти'],
 ['Nachricht','Message','Mensaje','Сообщение'],['Nachricht schreiben','Write a message','Escribe un mensaje','Напиши сообщение'],
 ['Warte auf Verbindung …','Connecting …','Conectando …','Подключение …'],
 ['Kamera und Mikrofon werden vorbereitet …','Starting camera and microphone …','Preparando cámara y micrófono …','Включение камеры и микрофона …'],
 ['Raum geöffnet. Sende den Gastlink an dein Gegenüber.','Your room is open. Invite your guest above.','Sala abierta. Invita a tu contacto.','Комната открыта. Пригласи гостя.'],
 ['Verbindung zu Louis wird hergestellt …','Connecting to Louis …','Conectando con Louis …','Подключение к Луису …'],
 ['Live verbunden.','Connected.','Conectado.','На связи.'],
 ['Gespräch beendet.','Call ended.','Llamada finalizada.','Звонок завершён.'],
 ['Du hast den Raum verlassen.','You left the room.','Has salido de la sala.','Ты вышел из комнаты.'],
 ['Gastlink kopiert.','Link copied.','Enlace copiado.','Ссылка скопирована.'],
 ['Bitte den markierten Gastlink kopieren.','Copy the selected link.','Copia el enlace seleccionado.','Скопируй выделенную ссылку.'],
 ['Hintergrund wird vorbereitet …','Preparing background …','Preparando fondo …','Подготовка фона …'],
 ['Hintergrund aktiv.','Background active.','Fondo activo.','Фон включён.'],
 ['Effekt nicht verfügbar. Originalkamera aktiv.','Effect unavailable. Original camera active.','Efecto no disponible. Cámara original activa.','Эффект недоступен. Исходная камера активна.'],
 ['Zugang ungültig, Raum belegt oder Einladung abgelaufen.','Room busy or invitation invalid or expired.','Sala ocupada o invitación no válida.','Комната занята или приглашение недействительно.'],
 ['Kamera und Mikrofon konnten nicht gestartet werden. Prüfe Geräte, Browserfreigabe und HTTPS.','Check your camera, microphone, browser permissions and HTTPS.','Comprueba cámara, micrófono, permisos y HTTPS.','Проверь камеру, микрофон, разрешения и HTTPS.'],
 ['Hier geht es zu unserem 1:1-Gespräch.','Join our private call.','Únete a nuestra llamada.','Присоединяйся к звонку.'],
 ['Bitte kopiere den Gastlink und verschicke ihn direkt.','Copy and send the guest link.','Copia y envía el enlace.','Скопируй и отправь ссылку.'],
 ['Bitte eine Datei zwischen 1 Byte und 5 MB wählen.','Choose a file between 1 byte and 5 MB.','Selecciona un archivo de 1 byte a 5 MB.','Выбери файл от 1 байта до 5 МБ.'],
 ['Datei konnte nicht gesendet werden.','File transfer failed.','Error al enviar el archivo.','Ошибка передачи файла.'],
 ...['Der Raum antwortet nicht. Bitte erneut versuchen.','Verbindung zum Raum unterbrochen.','Medienverbindung fehlgeschlagen. Bitte Netzwerk oder Relay prüfen.','Verbindungsaufbau fehlgeschlagen. Bitte erneut beitreten.'].map(message=>[message,'Connection failed. Please reconnect.','Error de conexión. Vuelve a entrar.','Ошибка подключения. Подключись снова.'])
];
const languages=['de','en','es','ru'];
let language;
export function t(source) {
  const row=rows.find(values=>values.includes(source));
  return row ? row[languages.indexOf(language)] : source;
}
function translateRoom(){
  language=localStorage.getItem('louislucid-language') || 'en';
  document.documentElement.lang=language;
  const walker=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(node.parentElement.closest('#messages,svg')) continue;
    const value=node.data.trim();
    if(value && t(value)!==value) node.data=node.data.replace(value,t(value));
  }
  for(const node of document.querySelectorAll('main [title],main [placeholder],main [aria-label]')){
    for(const attr of ['title','placeholder','aria-label']){
      const value=node.getAttribute(attr);
      if(value && t(value)!==value) node.setAttribute(attr,t(value));
    }
  }
}
translateRoom();
window.addEventListener('storage',translateRoom);
new MutationObserver(translateRoom).observe(document.querySelector('main'),{
  subtree:true,childList:true,attributes:true,attributeFilter:['title','aria-label','placeholder']
});
