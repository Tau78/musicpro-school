(function () {
  var STORE = "mps-ios12-session";
  var cfg = null;
  var session = null;
  var staffMe = null;

  function $(id) { return document.getElementById(id); }
  function text(el, value) { if (el) el.textContent = value; }
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function page() { return document.body.getAttribute("data-page") || ""; }
  function queryParam(name) {
    var search = location.search || "";
    if (search.charAt(0) === "?") search = search.substring(1);
    var parts = search.split("&");
    var i;
    for (i = 0; i < parts.length; i++) {
      var kv = parts[i].split("=");
      if (decodeURIComponent(kv[0] || "") === name) {
        return decodeURIComponent((kv[1] || "").replace(/\+/g, " "));
      }
    }
    return "";
  }
  function loadSession() {
    try { session = JSON.parse(localStorage.getItem(STORE) || "null"); }
    catch (e) { session = null; }
  }
  function saveSession(next) {
    session = next;
    if (next) localStorage.setItem(STORE, JSON.stringify(next));
    else localStorage.removeItem(STORE);
  }
  function token() { return session && session.access_token ? session.access_token : ""; }

  function request(url, options) {
    options = options || {};
    var headers = options.headers || {};
    if (options.json) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(options.json);
    }
    if (options.auth !== false && token()) headers.Authorization = "Bearer " + token();
    if (cfg && url.indexOf(cfg.url) === 0) {
      headers.apikey = cfg.anonKey;
      if (!headers.Authorization) headers.Authorization = "Bearer " + cfg.anonKey;
    }
    options.headers = headers;
    var crossOrigin = cfg && url.indexOf(cfg.url) === 0;
    options.credentials = crossOrigin ? "omit" : "include";
    return fetch(url, options).then(function (res) {
      return res.text().then(function (raw) {
        var data = null;
        try { data = raw ? JSON.parse(raw) : null; } catch (e) { data = { message: raw }; }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  function loadConfig() {
    if (cfg) return Promise.resolve(cfg);
    return request("/api/ios12/config", { auth: false }).then(function (res) {
      if (!res.ok || !res.data || !res.data.url) throw new Error("Configurazione non disponibile.");
      cfg = { url: res.data.url.replace(/\/$/, ""), anonKey: res.data.anonKey };
      return cfg;
    });
  }

  function setCookies() {
    return request("/api/ios12/session", {
      method: "POST",
      auth: false,
      json: { access_token: session.access_token, refresh_token: session.refresh_token }
    }).then(function (res) { return res.ok; });
  }

  function refreshSession() {
    if (!session || !session.refresh_token) return Promise.resolve(false);
    return request(cfg.url + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      auth: false,
      json: { refresh_token: session.refresh_token }
    }).then(function (res) {
      if (!res.ok || !res.data || !res.data.access_token) return false;
      saveSession({
        access_token: res.data.access_token,
        refresh_token: res.data.refresh_token || session.refresh_token,
        user_id: session.user_id || ""
      });
      return setCookies();
    });
  }

  function api(path, options) {
    return request(path, options).then(function (res) {
      if (res.status !== 401) return res;
      return refreshSession().then(function (ok) {
        if (!ok) {
          saveSession(null);
          location.href = "/ios12/login.html";
          throw new Error("login");
        }
        return request(path, options);
      });
    });
  }

  function errMsg(res, fallback) {
    var data = res && res.data ? res.data : {};
    return data.message || data.error || fallback || "Errore.";
  }

  function isArray(value) {
    return Object.prototype.toString.call(value) === "[object Array]";
  }

  function listOf(data, keys) {
    var i;
    if (!data) return [];
    if (isArray(data)) return data;
    for (i = 0; i < keys.length; i++) {
      if (isArray(data[keys[i]])) return data[keys[i]];
    }
    return [];
  }

  function canFlag(name, fallback) {
    var can = staffMe && staffMe.can ? staffMe.can : null;
    if (!can || can[name] == null) return fallback !== false;
    return !!can[name];
  }

  function memberOf(row) {
    if (!row) return {};
    if (row.member) return row.member;
    return row;
  }

  function personName(row) {
    var m = memberOf(row);
    var first = m.first_name || m.firstName || m.nome || "";
    var last = m.last_name || m.lastName || m.cognome || "";
    var full = (first + " " + last).replace(/^\s+|\s+$/g, "");
    return full || m.memberName || m.member_name || m.name || m.full_name || m.fullName || m.email || "";
  }

  function firstName() {
    var m = staffMe && staffMe.member ? staffMe.member : {};
    return m.first_name || m.firstName || m.nome || "";
  }

  function deskLabel() {
    var desk = String((staffMe && staffMe.desk) || "").toLowerCase();
    if (desk === "admin" || desk === "amministratore") return "Amministratore";
    if (desk === "sportello" || desk === "collaboratore") return "Sportello";
    if (desk === "segreteria") return "Segreteria";
    var roles = (staffMe && staffMe.roles) || [];
    var i;
    var hasAdmin = false;
    var hasSegreteria = false;
    var hasCollab = false;
    for (i = 0; i < roles.length; i++) {
      var role = String(roles[i] || "").toLowerCase();
      if (role === "admin") hasAdmin = true;
      if (role === "segreteria") hasSegreteria = true;
      if (role === "collaboratore") hasCollab = true;
    }
    if (hasAdmin) return "Amministratore";
    if (hasSegreteria) return "Segreteria";
    if (hasCollab) return "Sportello";
    return "Segreteria";
  }

  function roleLabels(roles) {
    var map = {
      admin: "Amministratore",
      docente: "Docente",
      associato: "Associato",
      segreteria: "Segreteria",
      social: "Social",
      tutore: "Tutore",
      collaboratore: "Collaboratore"
    };
    var out = [];
    var i;
    roles = roles || [];
    for (i = 0; i < roles.length; i++) {
      var key = String(roles[i] || "").toLowerCase();
      out.push(map[key] || roles[i]);
    }
    return out.join(", ");
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function todayValue() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function when(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function timeOnly(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function toIso(localValue) {
    if (!localValue) return "";
    var d = new Date(localValue);
    if (isNaN(d.getTime())) return localValue;
    return d.toISOString();
  }

  function localDateTimeIso(dateStr, timeStr) {
    var dateParts = String(dateStr || "").split("-");
    var timeParts = String(timeStr || "").split(":");
    if (dateParts.length < 3) return "";
    var d = new Date(
      Number(dateParts[0]),
      Number(dateParts[1]) - 1,
      Number(dateParts[2]),
      Number(timeParts[0] || 0),
      Number(timeParts[1] || 0),
      0,
      0
    );
    if (isNaN(d.getTime())) return "";
    return d.toISOString();
  }

  function bookingStart(row) {
    return row.startAt || row.start_at || row.startsAt || row.starts_at || "";
  }
  function bookingEnd(row) {
    return row.endAt || row.end_at || row.endsAt || row.ends_at || "";
  }
  function bookingId(row) {
    return row.id || row.bookingId || row.booking_id || "";
  }
  function roomName(row) {
    if (!row) return "";
    if (row.roomName || row.room_name) return row.roomName || row.room_name;
    if (row.room && (row.room.name || row.room.room_name)) return row.room.name || row.room.room_name;
    return row.sala || "";
  }
  function lessonTitle(row) {
    return row.title || row.courseName || row.course_name || row.name || row.course || "Lezione";
  }

  function showError(err) {
    if (err && (err.message === "login" || err.message === "associato")) return;
    var app = $("app") || $("msg");
    if (!app) return;
    if (app.id === "msg") {
      app.className = "err";
      text(app, err && err.message ? err.message : "Errore.");
      return;
    }
    app.innerHTML = '<p class="err">' + esc(err && err.message ? err.message : "Errore.") + "</p>";
  }

  function nav() {
    var el = $("nav");
    if (!el) return;
    var html = "";
    html += '<a href="/ios12/segreteria.html">Home</a>';
    if (canFlag("bookings", true)) html += '<a href="/ios12/segreteria-prove.html">Prove</a>';
    if (canFlag("bookings", true) || canFlag("rooms", true)) html += '<a href="/ios12/segreteria-prenotazioni.html">Sale</a>';
    html += '<a href="/ios12/segreteria-associati.html">Associati</a>';
    if (canFlag("lessons", true)) html += '<a href="/ios12/segreteria-lezioni.html">Scuola</a>';
    if (canFlag("quotas", true)) html += '<a href="/ios12/segreteria-quote.html">Quote</a>';
    html += '<a href="/ios12/segreteria-impostazioni.html">Impostazioni</a>';
    el.innerHTML = html;
  }

  function requireStaff() {
    loadSession();
    if (!session || !session.access_token) {
      location.href = "/ios12/login.html";
      return Promise.reject(new Error("login"));
    }
    return loadConfig().then(function () {
      return api("/api/ios12/staff/me");
    }).then(function (res) {
      if (res.status === 401) {
        saveSession(null);
        location.href = "/ios12/login.html";
        throw new Error("login");
      }
      if (!res.ok) throw new Error(errMsg(res, "Accesso segreteria non disponibile."));
      staffMe = res.data || {};
      if (!staffMe.staff) {
        location.href = "/ios12/home.html";
        throw new Error("associato");
      }
      nav();
      return staffMe;
    });
  }

  function sendQuotaLink(memberId, returnPath) {
    return api("/api/ios12/staff/quota-link", {
      method: "POST",
      json: { memberId: memberId, returnPath: returnPath || "/ios12/segreteria-quote.html" }
    }).then(function (res) {
      if (res.data && res.data.url) {
        location.href = res.data.url;
        return;
      }
      throw new Error(errMsg(res, "Link quota non disponibile."));
    });
  }

  function hubPage() {
    requireStaff().then(function () {
      return api("/api/ios12/staff/hub");
    }).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Dashboard non disponibile."));
      var data = res.data || {};
      var pending = data.pendingApprovalCount != null ? data.pendingApprovalCount : (data.pending_approval_count || 0);
      var coda = data.codaCount != null ? data.codaCount : (data.coda_count || 0);
      var arrears = data.arrearsCount != null ? data.arrearsCount : (data.arrears_count || 0);
      var lessons = listOf(data, ["todayLessons", "today_lessons", "lessons"]);
      var bookings = listOf(data, ["todayBookings", "today_bookings", "bookings"]);
      var html = "<h1>Ciao " + esc(firstName()) + " · " + esc(deskLabel()) + "</h1>";
      html += '<div class="pills">';
      if (pending > 0 && canFlag("bookings", true)) {
        html += '<a class="pill" href="/ios12/segreteria-prove.html">' + esc(pending) + " da approvare</a>";
      }
      if (coda > 0 && canFlag("lessons", true)) {
        html += '<a class="pill" href="/ios12/segreteria-lezioni.html">' + esc(coda) + " da fare</a>";
      }
      if (arrears > 0 && canFlag("lessons", true)) {
        html += '<a class="pill" href="/ios12/segreteria-lezioni.html">' + esc(arrears) + " presenze</a>";
      }
      html += "</div>";
      html += '<div class="grid2">';
      html += '<div class="card"><h2>Lezioni oggi</h2>';
      if (!canFlag("lessons", true)) html += '<p class="muted">Non disponibili per questo ruolo.</p>';
      else if (!lessons.length) html += '<p class="muted">Nessuna lezione oggi.</p>';
      else {
        var i;
        for (i = 0; i < lessons.length && i < 8; i++) {
          html += '<div class="row"><strong>' + esc(lessonTitle(lessons[i])) + "</strong><br>";
          html += '<span class="muted">' + esc(timeOnly(bookingStart(lessons[i])) || when(bookingStart(lessons[i])));
          if (roomName(lessons[i])) html += " · " + esc(roomName(lessons[i]));
          html += "</span></div>";
        }
      }
      html += "</div>";
      html += '<div class="card"><h2>Prenotazioni di oggi</h2>';
      if (!bookings.length) html += '<p class="muted">Nessuna prenotazione oggi.</p>';
      else {
        for (i = 0; i < bookings.length && i < 10; i++) {
          html += '<div class="row"><strong>' + esc(personName(bookings[i]) || roomName(bookings[i]) || "Prenotazione") + "</strong><br>";
          html += '<span class="muted">' + esc(timeOnly(bookingStart(bookings[i])) || when(bookingStart(bookings[i])));
          if (roomName(bookings[i])) html += " · " + esc(roomName(bookings[i]));
          html += "</span></div>";
        }
      }
      html += "</div></div>";
      html += '<div class="card shortcuts"><h2>Scorciatoie</h2>';
      if (canFlag("bookings", true)) html += '<a class="btn" href="/ios12/segreteria-prove.html">Prove</a>';
      if (canFlag("bookings", true) || canFlag("rooms", true)) html += '<a class="btn" href="/ios12/segreteria-prenotazioni.html">Prenotazioni</a>';
      html += '<a class="btn" href="/ios12/segreteria-associati.html">Associati</a>';
      if (canFlag("lessons", true)) html += '<a class="btn" href="/ios12/segreteria-lezioni.html">Lezioni</a>';
      if (canFlag("quotas", true)) html += '<a class="btn" href="/ios12/segreteria-quote.html">Quote</a>';
      html += "</div>";
      html += '<p><a class="btn secondary" href="/ios12/home.html?associato=1">Area associato</a></p>';
      $("app").innerHTML = html;
    }).catch(showError);
  }

  function proveCard(row, pending) {
    var id = bookingId(row);
    var html = '<div class="card">';
    html += "<p><strong>" + esc(personName(row) || "Associato") + "</strong></p>";
    html += "<p>" + esc(when(bookingStart(row)));
    if (bookingEnd(row)) html += " – " + esc(timeOnly(bookingEnd(row)));
    html += "</p>";
    html += '<p class="muted">' + esc(roomName(row) || "") + (row.status ? " · " + esc(row.status) : "") + "</p>";
    if (row.notes) html += "<p>" + esc(row.notes) + "</p>";
    if (pending && id) {
      html += '<label for="notes-' + esc(id) + '">Note</label>';
      html += '<input id="notes-' + esc(id) + '" maxlength="200">';
      html += '<button type="button" data-approve="' + esc(id) + '">Approva</button> ';
      html += '<button type="button" class="secondary" data-reject="' + esc(id) + '">Rifiuta</button>';
    }
    html += "</div>";
    return html;
  }

  function bindProveActions() {
    var buttons = $("app").getElementsByTagName("button");
    var i;
    for (i = 0; i < buttons.length; i++) {
      buttons[i].onclick = function () {
        var approveId = this.getAttribute("data-approve");
        var rejectId = this.getAttribute("data-reject");
        var id = approveId || rejectId;
        if (!id) return;
        var notesEl = $("notes-" + id);
        var notes = notesEl ? notesEl.value : "";
        var action = approveId ? "approve" : "reject";
        this.disabled = true;
        api("/api/ios12/staff/prove", {
          method: "POST",
          json: { bookingId: id, action: action, notes: notes || undefined }
        }).then(function (res) {
          if (!res.ok) throw new Error(errMsg(res, "Operazione non riuscita."));
          provePage();
        }).catch(showError);
      };
    }
  }

  function provePage() {
    requireStaff().then(function () {
      if (!canFlag("bookings", true)) throw new Error("Prove non disponibili per questo ruolo.");
      return Promise.all([
        api("/api/ios12/staff/prove?filter=pending_approval"),
        api("/api/ios12/staff/prove?filter=upcoming")
      ]);
    }).then(function (parts) {
      if (!parts[0].ok) throw new Error(errMsg(parts[0], "Elenco prove non disponibile."));
      var pending = listOf(parts[0].data, ["items", "bookings", "prove", "pending"]);
      var upcoming = parts[1].ok ? listOf(parts[1].data, ["items", "bookings", "prove", "upcoming"]) : [];
      var html = "<h1>Prove</h1>";
      html += "<h2>Da approvare</h2>";
      if (!pending.length) html += '<p class="muted">Nessuna prova da approvare.</p>';
      var i;
      for (i = 0; i < pending.length; i++) html += proveCard(pending[i], true);
      html += "<h2>Prossime</h2>";
      if (!upcoming.length) html += '<p class="muted">Nessuna prova in programma.</p>';
      for (i = 0; i < upcoming.length; i++) html += proveCard(upcoming[i], false);
      $("app").innerHTML = html;
      bindProveActions();
    }).catch(showError);
  }

  function unpaidBooking(row) {
    var pay = row.paymentStatus || row.payment_status || "";
    var status = row.status || "";
    return status !== "cancelled" && (pay === "unpaid" || pay === "link_sent" || pay === "pending" || row.needsPayment === true);
  }

  function prenotazioniPage() {
    var rooms = [];
    var selectedMemberId = "";
    var selectedMemberName = "";
    requireStaff().then(function () {
      if (!canFlag("bookings", true) && !canFlag("rooms", true)) {
        throw new Error("Prenotazioni non disponibili per questo ruolo.");
      }
      return api("/api/ios12/staff/hub");
    }).then(function (hub) {
      rooms = listOf(hub.data || {}, ["rooms", "bookingRooms"]);
      var dateValue = todayValue();
      var opts = "";
      var i;
      for (i = 0; i < rooms.length; i++) {
        opts += '<option value="' + esc(rooms[i].id) + '">' + esc(rooms[i].name || rooms[i].room_name || "Sala") + "</option>";
      }
      $("app").innerHTML =
        "<h1>Prenotazioni</h1>" +
        '<div class="card"><label for="day">Giorno</label>' +
        '<input id="day" type="date" value="' + dateValue + '">' +
        '<button id="load-day" type="button">Mostra</button></div>' +
        '<div id="day-list"></div>' +
        '<div class="card"><h2>Nuova prenotazione</h2>' +
        '<label for="member-q">Cerca associato</label><input id="member-q">' +
        '<button id="search-member" type="button">Cerca</button>' +
        '<div id="member-hits"></div>' +
        '<p id="picked" class="muted">Nessun associato selezionato.</p>' +
        '<label for="room">Sala</label><select id="room">' + (opts || '<option value="">Nessuna sala</option>') + "</select>" +
        '<label for="book-day">Giorno</label><input id="book-day" type="date" value="' + dateValue + '">' +
        '<label for="start-time">Inizio</label><input id="start-time" type="time" value="10:00">' +
        '<label for="end-time">Fine</label><input id="end-time" type="time" value="12:00">' +
        '<label for="notes">Note</label><input id="notes">' +
        '<button id="create-booking" type="button">Crea prenotazione</button>' +
        '<p id="msg" class="muted"></p></div>';
      $("load-day").onclick = loadDay;
      $("search-member").onclick = function () {
        api("/api/ios12/staff/members?q=" + encodeURIComponent($("member-q").value || "")).then(function (res) {
          if (!res.ok) throw new Error(errMsg(res, "Ricerca non riuscita."));
          var rows = listOf(res.data, ["items", "members"]);
          var html = "";
          var r;
          if (!rows.length) html = '<p class="muted">Nessun associato.</p>';
          for (r = 0; r < rows.length; r++) {
            html += '<button type="button" class="secondary" data-member="' + esc(rows[r].id) + '" data-name="' + esc(personName(rows[r])) + '">' + esc(personName(rows[r])) + "</button>";
          }
          $("member-hits").innerHTML = html;
          var picks = $("member-hits").getElementsByTagName("button");
          for (r = 0; r < picks.length; r++) {
            picks[r].onclick = function () {
              selectedMemberId = this.getAttribute("data-member");
              selectedMemberName = this.getAttribute("data-name") || "";
              text($("picked"), "Selezionato: " + selectedMemberName);
            };
          }
        }).catch(showError);
      };
      $("create-booking").onclick = function () {
        if (!selectedMemberId) {
          $("msg").className = "err";
          text($("msg"), "Seleziona un associato.");
          return;
        }
        text($("msg"), "Salvo…");
        api("/api/ios12/staff/bookings", {
          method: "POST",
          json: {
            roomId: $("room").value,
            memberId: selectedMemberId,
            startAt: localDateTimeIso($("book-day").value, $("start-time").value),
            endAt: localDateTimeIso($("book-day").value, $("end-time").value),
            notes: $("notes").value || undefined
          }
        }).then(function (res) {
          if (!res.ok) throw new Error(errMsg(res, "Prenotazione non riuscita."));
          $("msg").className = "ok";
          text($("msg"), "Prenotazione creata.");
          loadDay();
        }).catch(function (err) {
          $("msg").className = "err";
          text($("msg"), err.message);
        });
      };
      loadDay();
    }).catch(showError);
  }

  function loadDay() {
    var date = $("day") ? $("day").value : todayValue();
    var box = $("day-list");
    if (box) box.innerHTML = '<p class="muted">Carico…</p>';
    api("/api/ios12/staff/bookings?date=" + encodeURIComponent(date)).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Prenotazioni non disponibili."));
      var rows = listOf(res.data, ["items", "bookings"]);
      var extraRooms = listOf(res.data || {}, ["rooms"]);
      if (extraRooms.length && $("room") && !$("room").options.length) {
        var opts = "";
        var r;
        for (r = 0; r < extraRooms.length; r++) {
          opts += '<option value="' + esc(extraRooms[r].id) + '">' + esc(extraRooms[r].name || "Sala") + "</option>";
        }
        $("room").innerHTML = opts;
      }
      var html = "";
      var i;
      if (!rows.length) html = '<p class="muted">Nessuna prenotazione in questo giorno.</p>';
      for (i = 0; i < rows.length; i++) {
        var row = rows[i];
        var id = bookingId(row);
        html += '<div class="card"><p><strong>' + esc(personName(row) || "Associato") + "</strong></p>";
        html += "<p>" + esc(when(bookingStart(row)));
        if (bookingEnd(row)) html += " – " + esc(timeOnly(bookingEnd(row)));
        html += "</p>";
        html += '<p class="muted">' + esc(roomName(row) || "") + " · " + esc(row.status || "") + " · " + esc(row.paymentStatus || row.payment_status || "") + "</p>";
        if (id && unpaidBooking(row)) html += '<button type="button" data-cash="' + esc(id) + '">Incasso contanti</button> ';
        if (id && row.status !== "cancelled") html += '<button type="button" class="secondary" data-cancel="' + esc(id) + '">Annulla</button>';
        html += "</div>";
      }
      if (box) box.innerHTML = html;
      if (!box) return;
      var buttons = box.getElementsByTagName("button");
      for (i = 0; i < buttons.length; i++) {
        buttons[i].onclick = function () {
          var cashId = this.getAttribute("data-cash");
          var cancelId = this.getAttribute("data-cancel");
          var path = cashId
            ? "/api/ios12/staff/bookings/" + encodeURIComponent(cashId) + "/cash"
            : "/api/ios12/staff/bookings/" + encodeURIComponent(cancelId) + "/cancel";
          this.disabled = true;
          api(path, { method: "POST", json: {} }).then(function (saved) {
            if (!saved.ok) throw new Error(errMsg(saved, "Operazione non riuscita."));
            loadDay();
          }).catch(showError);
        };
      }
    }).catch(showError);
  }

  function associatiPage() {
    requireStaff().then(function () {
      $("app").innerHTML =
        "<h1>Associati</h1>" +
        '<div class="card"><label for="q">Cerca</label><input id="q" placeholder="Nome, email o telefono">' +
        '<button id="search" type="button">Cerca</button></div>' +
        '<div id="list"><p class="muted">Scrivi un nome e cerca.</p></div>';
      $("search").onclick = searchMembers;
      $("q").onkeydown = function (ev) {
        ev = ev || window.event;
        if (ev.keyCode === 13) {
          if (ev.preventDefault) ev.preventDefault();
          searchMembers();
        }
      };
    }).catch(showError);
  }

  function searchMembers() {
    var q = $("q") ? $("q").value : "";
    $("list").innerHTML = '<p class="muted">Cerco…</p>';
    api("/api/ios12/staff/members?q=" + encodeURIComponent(q)).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Ricerca non riuscita."));
      var rows = listOf(res.data, ["items", "members"]);
      var html = "";
      var i;
      if (!rows.length) html = '<p class="muted">Nessun associato.</p>';
      for (i = 0; i < rows.length; i++) {
        var row = rows[i];
        html += '<a class="card tap" href="/ios12/segreteria-associato.html?id=' + encodeURIComponent(row.id) + '">';
        html += "<p><strong>" + esc(personName(row)) + "</strong></p>";
        html += '<p class="muted">' + esc(row.email || "") + (row.phone ? " · " + esc(row.phone) : "") + "</p></a>";
      }
      $("list").innerHTML = html;
    }).catch(showError);
  }

  function associatoPage() {
    var id = queryParam("id");
    requireStaff().then(function () {
      if (!id) throw new Error("Associato non indicato.");
      return api("/api/ios12/staff/members/" + encodeURIComponent(id));
    }).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Scheda non disponibile."));
      var data = res.data || {};
      var m = data.member || data.item || data;
      var quota = m.quota || data.quota || data.quotaAnno || data.membership || {};
      var credits = m.credits != null ? m.credits : (data.credits != null ? data.credits : (data.creditBalance || data.credit_balance));
      if (credits && typeof credits === "object") {
        credits = credits.available != null ? credits.available : credits.balance;
      }
      var quotaLabel = "—";
      if (quota === true || data.quotaOk === true || data.quota_ok === true) quotaLabel = "In regola";
      else if (quota === false || data.quotaOk === false || data.quota_ok === false) quotaLabel = "Da pagare";
      else if (quota && typeof quota === "object") {
        if (quota.ok === true || quota.paid === true || quota.status === "paid") quotaLabel = "In regola";
        else if (quota.year || quota.fiscalYear || quota.fiscal_year) {
          quotaLabel = (quota.ok || quota.paid ? "In regola" : "Da pagare") + " · " + (quota.year || quota.fiscalYear || quota.fiscal_year);
        } else if (quota.status) quotaLabel = String(quota.status);
        else quotaLabel = "Da pagare";
      }
      var phone = m.phone || data.phone || "";
      var html = "<h1>" + esc(personName(m) || "Associato") + "</h1>";
      html += '<p><a href="/ios12/segreteria-associati.html">Torna alla ricerca</a></p>';
      html += '<div class="card"><h2>Anagrafica</h2>';
      html += "<p>" + esc(m.email || "") + "</p>";
      html += "<p>Telefono: " + (phone ? '<a href="tel:' + esc(phone) + '">' + esc(phone) + "</a>" : "—") + "</p>";
      html += "<p>Codice fiscale: " + esc(m.taxCode || m.tax_code || "—") + "</p>";
      html += "</div>";
      html += '<div class="card"><h2>Quota anno</h2><p>' + esc(quotaLabel) + "</p>";
      if (canFlag("quotas", true) || canFlag("members", true)) {
        html += '<button id="quota-link" type="button">Invia link quota</button>';
      }
      html += '<p id="msg" class="muted"></p></div>';
      html += '<div class="card"><h2>Crediti</h2><p>' + esc(credits == null ? "—" : credits) + "</p></div>";
      $("app").innerHTML = html;
      var btn = $("quota-link");
      if (btn) {
        btn.onclick = function () {
          text($("msg"), "Preparo il link…");
          sendQuotaLink(m.id || id, "/ios12/segreteria.html").catch(function (err) {
            $("msg").className = "err";
            text($("msg"), err.message);
          });
        };
      }
    }).catch(showError);
  }

  function lezioniPage() {
    requireStaff().then(function () {
      if (!canFlag("lessons", true)) throw new Error("Scuola non disponibile per questo ruolo.");
      return api("/api/ios12/staff/lezioni");
    }).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Lezioni non disponibili."));
      var data = res.data || {};
      if (data.enabled === false) throw new Error("Modulo lezioni non attivo.");
      var today = listOf(data, ["todayLessons", "today_lessons", "today", "lessons"]);
      var coda = listOf(data, ["pendingCourses", "pending_courses", "coda", "pending", "queue"]);
      var changes = listOf(data, ["changeRequests", "change_requests"]);
      var html = "<h1>Lezioni</h1>";
      if (data.arrearsCount) {
        html += '<p class="pill">' + esc(data.arrearsCount) + " presenze da segnare</p>";
      }
      html += "<h2>Oggi</h2>";
      if (!today.length) html += '<p class="muted">Nessuna lezione oggi.</p>';
      var i;
      for (i = 0; i < today.length; i++) {
        html += '<div class="card"><p><strong>' + esc(lessonTitle(today[i])) + "</strong></p>";
        html += "<p>" + esc(when(bookingStart(today[i])) || today[i].time || today[i].startsAt || "") + "</p>";
        html += '<p class="muted">' + esc(roomName(today[i]) || "") + (today[i].titularName || today[i].teacherName || today[i].teacher_name ? " · " + esc(today[i].titularName || today[i].teacherName || today[i].teacher_name) : "") + "</p></div>";
      }
      html += "<h2>Corsi in attesa</h2>";
      if (!coda.length) html += '<p class="muted">Nessun corso in attesa.</p>';
      for (i = 0; i < coda.length; i++) {
        html += '<div class="card"><p><strong>' + esc(coda[i].name || lessonTitle(coda[i]) || "Corso") + "</strong></p>";
        if (coda[i].holdUntil) html += '<p class="muted">In attesa fino al ' + esc(coda[i].holdUntil) + "</p>";
        html += "</div>";
      }
      html += "<h2>Richieste di modifica</h2>";
      if (!changes.length) html += '<p class="muted">Nessuna richiesta.</p>';
      for (i = 0; i < changes.length; i++) {
        html += '<div class="card"><p>' + esc(when(changes[i].requestedStartsAt) || "Richiesta") + "</p>";
        if (changes[i].note) html += "<p>" + esc(changes[i].note) + "</p>";
        html += "</div>";
      }
      html += '<p class="muted">Da questa pagina si consulta. Le modifiche restano sul sito attuale.</p>';
      $("app").innerHTML = html;
    }).catch(showError);
  }

  function quotePage() {
    requireStaff().then(function () {
      if (!canFlag("quotas", true)) throw new Error("Quote non disponibili per questo ruolo.");
      return api("/api/ios12/staff/quote");
    }).then(function (res) {
      if (!res.ok) throw new Error(errMsg(res, "Quote non disponibili."));
      var data = res.data || {};
      var year = data.fiscalYear || data.year || data.fiscal_year || data.currentYear || "";
      var rows = listOf(data, ["items", "members", "unpaid", "quote"]);
      var html = "<h1>Quote</h1>";
      html += "<p>Chi non ha pagato" + (year ? " l’anno " + esc(year) : " l’anno corrente") + ".</p>";
      if (!rows.length) html += '<p class="muted">Tutti in regola.</p>';
      var i;
      for (i = 0; i < rows.length; i++) {
        var row = rows[i];
        var id = row.id || row.memberId || row.member_id || (row.member && row.member.id) || "";
        html += '<div class="card"><p><strong>' + esc(personName(row) || "Associato") + "</strong></p>";
        html += '<p class="muted">' + esc(row.email || (row.member && row.member.email) || "") + "</p>";
        if (id) {
          html += '<a class="btn secondary" href="/ios12/segreteria-associato.html?id=' + encodeURIComponent(id) + '">Scheda</a> ';
          html += '<button type="button" data-quota="' + esc(id) + '">Invia link</button>';
        }
        html += "</div>";
      }
      html += '<p id="msg" class="muted"></p>';
      $("app").innerHTML = html;
      var buttons = $("app").getElementsByTagName("button");
      for (i = 0; i < buttons.length; i++) {
        buttons[i].onclick = function () {
          var memberId = this.getAttribute("data-quota");
          if (!memberId) return;
          text($("msg"), "Preparo il link…");
          sendQuotaLink(memberId, "/ios12/segreteria-quote.html").catch(function (err) {
            $("msg").className = "err";
            text($("msg"), err.message);
          });
        };
      }
    }).catch(showError);
  }

  function impostazioniPage() {
    requireStaff().then(function () {
      var m = staffMe.member || {};
      var html = "<h1>Impostazioni</h1>";
      html += '<div class="card"><p><strong>' + esc(personName(m) || firstName()) + "</strong></p>";
      html += "<p>" + esc(deskLabel()) + "</p>";
      html += "<p>Ruoli: " + esc(roleLabels(staffMe.roles) || "—") + "</p>";
      html += '<p><a class="btn secondary" href="/ios12/home.html?associato=1">Area associato</a></p>';
      html += '<button id="logout" type="button">Esci</button></div>';
      $("app").innerHTML = html;
      $("logout").onclick = function () {
        request("/api/ios12/logout", { method: "POST", auth: false }).then(function () {
          saveSession(null);
          location.href = "/ios12/login.html";
        });
      };
    }).catch(showError);
  }

  var current = page();
  if (current === "segreteria") hubPage();
  else if (current === "segreteria-prove") provePage();
  else if (current === "segreteria-prenotazioni") prenotazioniPage();
  else if (current === "segreteria-associati") associatiPage();
  else if (current === "segreteria-associato") associatoPage();
  else if (current === "segreteria-lezioni") lezioniPage();
  else if (current === "segreteria-quote") quotePage();
  else if (current === "segreteria-impostazioni") impostazioniPage();
})();
