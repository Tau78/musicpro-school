(function () {
  var STORE = "mps-ios12-session";
  var cfg = null;
  var session = null;
  var member = null;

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
  function staffLanding() {
    return request("/api/ios12/staff/me").then(function (me) {
      return !!(me && me.ok && me.data && me.data.staff);
    }, function () { return false; });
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
    // Supabase risponde Access-Control-Allow-Origin: *. Con credentials include Safari blocca login e REST.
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
        refresh_token: res.data.refresh_token || session.refresh_token
      });
      return setCookies();
    });
  }

  function setCookies() {
    return request("/api/ios12/session", {
      method: "POST",
      auth: false,
      json: { access_token: session.access_token, refresh_token: session.refresh_token }
    }).then(function (res) { return res.ok; });
  }

  function rest(path) {
    return request(cfg.url + "/rest/v1/" + path, {
      headers: { Accept: "application/json", Prefer: "return=representation" }
    });
  }
  function rpc(name, args) {
    return request(cfg.url + "/rest/v1/rpc/" + name, {
      method: "POST",
      json: args || {}
    });
  }

  function nav() {
    var el = $("nav");
    if (!el) return;
    el.innerHTML =
      '<a href="/ios12/home.html">Home</a>' +
      '<a href="/ios12/prenota.html">Prenota</a>' +
      '<a href="/ios12/mie.html">Prenotazioni</a>' +
      '<a href="/ios12/rette.html">Rette</a>' +
      '<a href="/ios12/shop.html">Crediti</a>' +
      '<a href="/ios12/market.html">Market</a>' +
      '<a href="/ios12/band.html">Band</a>' +
      '<a href="/ios12/impostazioni.html">Impostazioni</a>';
  }

  function requireAuth() {
    loadSession();
    if (!session || !session.access_token) {
      location.href = "/ios12/login.html";
      return Promise.reject(new Error("login"));
    }
    return loadConfig().then(function () {
      return rest("members?select=id,first_name,last_name,email,phone,is_active,tax_code,user_id&user_id=eq." + encodeURIComponent(session.user_id || "") + "&limit=1");
    }).then(function (res) {
      if (res.status === 401) {
        return refreshSession().then(function (ok) {
          if (!ok) {
            saveSession(null);
            location.href = "/ios12/login.html";
            throw new Error("login");
          }
          return rest("members?select=id,first_name,last_name,email,phone,is_active,tax_code,user_id&limit=1");
        });
      }
      return res;
    }).then(function (res) {
      var rows = res.data;
      if (!rows || !rows.length) {
        return rpc("ensure_member_linked", {}).then(function () {
          return rest("members?select=id,first_name,last_name,email,phone,is_active,tax_code,user_id&limit=1");
        });
      }
      return res;
    }).then(function (res) {
      var rows = res.data || [];
      if (!rows.length) throw new Error("Profilo associato non trovato.");
      member = rows[0];
      if (member.user_id && session) {
        session.user_id = member.user_id;
        saveSession(session);
      }
      if (page() === "home" && queryParam("associato") !== "1") {
        return staffLanding().then(function (isStaff) {
          if (isStaff) {
            location.href = "/ios12/segreteria.html";
            throw new Error("staff");
          }
          nav();
          return member;
        });
      }
      nav();
      return member;
    });
  }

  function showError(err) {
    if (err && (err.message === "login" || err.message === "staff")) return;
    var app = $("app") || $("msg");
    if (!app) return;
    if (app.id === "msg") {
      app.className = "err";
      text(app, err && err.message ? err.message : "Errore.");
      return;
    }
    app.innerHTML = '<p class="err">' + esc(err && err.message ? err.message : "Errore.") + "</p>";
  }

  function when(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function loginPage() {
    var form = $("login-form");
    var forgot = $("forgot-form");
    form.onsubmit = function (ev) {
      ev.preventDefault();
      text($("msg"), "Accesso…");
      $("msg").className = "muted";
      var email = $("email").value;
      var password = $("password").value;
      loadConfig().then(function () {
        return request("/api/auth/prepare-login", { method: "POST", auth: false, json: { email: email } });
      }).then(function () {
        return request(cfg.url + "/auth/v1/token?grant_type=password", {
          method: "POST",
          auth: false,
          json: { email: email, password: password }
        });
      }).then(function (res) {
        if (!res.ok || !res.data || !res.data.access_token) {
          throw new Error("Email o password non validi.");
        }
        saveSession({
          access_token: res.data.access_token,
          refresh_token: res.data.refresh_token,
          user_id: res.data.user && res.data.user.id ? res.data.user.id : ""
        });
        return setCookies();
      }).then(function (ok) {
        if (!ok) throw new Error("Sessione non impostata.");
        return rpc("ensure_member_linked", {});
      }).then(function () {
        return staffLanding();
      }).then(function (isStaff) {
        location.href = isStaff ? "/ios12/segreteria.html" : "/ios12/home.html";
      }).catch(showError);
    };
    forgot.onsubmit = function (ev) {
      ev.preventDefault();
      var email = $("forgot-email").value;
      request("/api/auth/forgot-password", { method: "POST", auth: false, json: { email: email } })
        .then(function (res) {
          $("msg").className = res.ok ? "ok" : "err";
          text($("msg"), (res.data && res.data.message) || "Controlla la posta.");
        }).catch(showError);
    };
  }

  function homePage() {
    requireAuth().then(function () {
      return Promise.all([
        rpc("get_member_credit_balance", { p_member_id: member.id }),
        rpc("member_quota_ok", { p_member_id: member.id }),
        rest("bookings?select=id,start_at,status,payment_status,room_id&member_id=eq." + member.id + "&status=neq.cancelled&source=neq.lesson&start_at=gte." + encodeURIComponent(new Date().toISOString()) + "&order=start_at.asc&limit=1"),
        rest("lesson_fees?select=id,remaining_eur,due_on,status,course_enrollment_id&member_id=eq." + member.id + "&status=in.(aperta,parziale)&order=due_on.asc")
      ]);
    }).then(function (parts) {
      var credits = parts[0].data;
      var creditLabel = credits && typeof credits === "object" ? (credits.available != null ? credits.available : credits.balance) : credits;
      var quotaOk = parts[1].data === true;
      var booking = (parts[2].data && parts[2].data[0]) || null;
      var fees = parts[3].data || [];
      var html = "<h1>Ciao, " + esc(member.first_name || "") + "</h1>";
      if (!quotaOk) {
        html += '<div class="card"><p>Quota associativa da rinnovare.</p><button id="pay-quota" type="button">Paga quota</button></div>';
      }
      if (!member.tax_code) {
        html += '<div class="card"><p>Manca il codice fiscale in anagrafica. Aprilo da Impostazioni.</p></div>';
      }
      html += '<div class="card"><p>Crediti sala: <strong>' + esc(creditLabel == null ? "0" : creditLabel) + "</strong></p></div>";
      html += '<div class="card"><p>Prossima prenotazione</p><p>' + (booking ? esc(when(booking.start_at)) : "Nessuna") + "</p></div>";
      html += '<div class="card"><p>Rette aperte: ' + fees.length + '</p><a class="btn" href="/ios12/rette.html">Apri rette</a></div>';
      html += '<p><a class="btn" href="/ios12/prenota.html">Prenota una sala</a></p>';
      $("app").innerHTML = html;
      var pay = $("pay-quota");
      if (pay) pay.onclick = payQuota;
    }).catch(showError);
  }

  function payQuota() {
    request("/api/onboarding/quota", {
      method: "POST",
      json: { returnPath: "/ios12/home.html" }
    }).then(function (res) {
      if (res.data && res.data.url) location.href = res.data.url;
      else throw new Error((res.data && (res.data.message || res.data.error)) || "Pagamento non disponibile.");
    }).catch(showError);
  }

  function prenotaPage() {
    var rooms = [];
    requireAuth().then(function () {
      return rest("rooms?select=id,name,default_duration_minutes,is_active,slug&is_active=eq.true&slug=neq.sandbox-test&order=sort_order.asc");
    }).then(function (res) {
      rooms = res.data || [];
      var opts = "";
      for (var i = 0; i < rooms.length; i++) {
        opts += '<option value="' + esc(rooms[i].id) + '">' + esc(rooms[i].name) + "</option>";
      }
      var today = new Date();
      function pad(n) { return n < 10 ? "0" + n : String(n); }
      var dateValue = today.getFullYear() + "-" + pad(today.getMonth() + 1) + "-" + pad(today.getDate());
      $("app").innerHTML =
        "<h1>Prenota</h1>" +
        '<label for="room">Sala</label><select id="room">' + opts + "</select>" +
        '<label for="date">Giorno</label><input id="date" type="date" value="' + dateValue + '">' +
        '<button id="load-slots" type="button">Mostra orari</button>' +
        '<div id="slots"></div><p id="msg" class="muted"></p>';
      $("load-slots").onclick = loadSlots;
    }).catch(showError);
  }

  function loadSlots() {
    var roomId = $("room").value;
    var date = $("date").value;
    text($("msg"), "Carico orari…");
    request("/api/prenotazioni/availability?roomId=" + encodeURIComponent(roomId) + "&date=" + encodeURIComponent(date))
      .then(function (res) {
        if (!res.ok) throw new Error((res.data && res.data.message) || "Orari non disponibili.");
        var slots = (res.data && res.data.slots) || [];
        var html = "";
        for (var i = 0; i < slots.length; i++) {
          var slot = slots[i];
          var start = slot.startAt || slot.start_at || slot.start;
          var end = slot.endAt || slot.end_at || slot.end;
          var free = slot.available !== false && slot.status !== "busy";
          if (!start) continue;
          html += '<div class="row">' + esc(when(start)) + " – " + esc(when(end)) + " ";
          if (free) html += '<button type="button" data-start="' + esc(start) + '" data-end="' + esc(end) + '">Prenota</button>';
          else html += '<span class="muted">Occupato</span>';
          html += "</div>";
        }
        $("slots").innerHTML = html || '<p class="muted">Nessun orario.</p>';
        text($("msg"), "");
        var buttons = $("slots").getElementsByTagName("button");
        for (var b = 0; b < buttons.length; b++) {
          buttons[b].onclick = function () {
            bookSlot(roomId, this.getAttribute("data-start"), this.getAttribute("data-end"));
          };
        }
      }).catch(showError);
  }

  function bookSlot(roomId, start, end) {
    text($("msg"), "Prenoto…");
    rpc("create_booking_safe", {
      p_room_id: roomId,
      p_member_id: member.id,
      p_start_at: start,
      p_end_at: end,
      p_provi_da_solo: false,
      p_band_id: null,
      p_notes: null,
      p_microphone_count: 0
    }).then(function (res) {
      var data = res.data || {};
      if (!res.ok || data.success === false) {
        throw new Error(data.error || data.message || "Prenotazione non riuscita.");
      }
      location.href = "/ios12/mie.html";
    }).catch(function (err) {
      $("msg").className = "err";
      text($("msg"), err.message);
    });
  }

  function miePage() {
    requireAuth().then(function () {
      return rest("bookings?select=id,start_at,end_at,status,payment_status,total_price_eur&member_id=eq." + member.id + "&status=neq.cancelled&source=neq.lesson&order=start_at.desc&limit=30");
    }).then(function (res) {
      var rows = res.data || [];
      var html = "<h1>Le mie prenotazioni</h1>";
      if (!rows.length) html += '<p class="muted">Nessuna prenotazione.</p>';
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var unpaid = row.status === "pending" && (row.payment_status === "unpaid" || row.payment_status === "link_sent");
        html += '<div class="card"><p>' + esc(when(row.start_at)) + "</p>";
        html += '<p class="muted">' + esc(row.status) + " · " + esc(row.payment_status || "") + "</p>";
        if (unpaid) html += '<button type="button" data-pay="' + esc(row.id) + '">Paga</button>';
        html += "</div>";
      }
      $("app").innerHTML = html;
      var buttons = $("app").getElementsByTagName("button");
      for (var b = 0; b < buttons.length; b++) {
        buttons[b].onclick = function () { payBooking(this.getAttribute("data-pay")); };
      }
    }).catch(showError);
  }

  function payBooking(id) {
    request("/api/prenotazioni/" + encodeURIComponent(id) + "/payment", {
      method: "POST",
      json: { returnPath: "/ios12/mie.html" }
    }).then(function (res) {
      if (res.data && res.data.url) location.href = res.data.url;
      else throw new Error((res.data && res.data.message) || "Pagamento non disponibile.");
    }).catch(showError);
  }

  function rettePage() {
    requireAuth().then(function () {
      return rest("lesson_fees?select=id,remaining_eur,amount_eur,due_on,status,course_enrollment_id,kind&member_id=eq." + member.id + "&status=in.(aperta,parziale)&order=due_on.asc");
    }).then(function (res) {
      var rows = res.data || [];
      var html = "<h1>Rette</h1>";
      html += '<p><button id="pay-quota" type="button">Paga quota associativa</button></p>';
      if (!rows.length) html += '<p class="muted">Nessuna retta aperta.</p>';
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        html += '<div class="card"><p>Scadenza ' + esc(row.due_on) + "</p>";
        html += "<p>Da pagare: " + esc(row.remaining_eur) + " €</p>";
        if (row.course_enrollment_id) {
          html += '<button type="button" data-enroll="' + esc(row.course_enrollment_id) + '">Paga</button>';
        }
        html += "</div>";
      }
      $("app").innerHTML = html;
      $("pay-quota").onclick = function () {
        request("/api/onboarding/quota", { method: "POST", json: { returnPath: "/ios12/rette.html" } })
          .then(function (pay) {
            if (pay.data && pay.data.url) location.href = pay.data.url;
            else throw new Error((pay.data && pay.data.message) || "Pagamento non disponibile.");
          }).catch(showError);
      };
      var buttons = $("app").getElementsByTagName("button");
      for (var b = 0; b < buttons.length; b++) {
        if (!buttons[b].getAttribute("data-enroll")) continue;
        buttons[b].onclick = function () {
          request("/api/lezioni/checkout", {
            method: "POST",
            json: { enrollmentId: this.getAttribute("data-enroll"), returnPath: "/ios12/rette.html" }
          }).then(function (pay) {
            if (pay.data && pay.data.url) location.href = pay.data.url;
            else throw new Error((pay.data && pay.data.message) || "Pagamento non disponibile.");
          }).catch(showError);
        };
      }
    }).catch(showError);
  }

  function shopPage() {
    requireAuth().then(function () {
      return Promise.all([
        rpc("get_member_credit_balance", { p_member_id: member.id }),
        rest("credit_packages?select=id,name,credits,price_eur,enabled&enabled=eq.true&order=sort_order.asc")
      ]);
    }).then(function (parts) {
      var credits = parts[0].data;
      var creditLabel = credits && typeof credits === "object" ? (credits.available != null ? credits.available : credits.balance) : credits;
      var rows = parts[1].data || [];
      var html = "<h1>Crediti sala</h1><p>Saldo: " + esc(creditLabel == null ? "0" : creditLabel) + "</p>";
      for (var i = 0; i < rows.length; i++) {
        html += '<div class="card"><p>' + esc(rows[i].name) + "</p><p>" + esc(rows[i].credits) + " crediti · " + esc(rows[i].price_eur) + " €</p>";
        html += '<button type="button" data-pack="' + esc(rows[i].id) + '">Acquista</button></div>';
      }
      $("app").innerHTML = html;
      var buttons = $("app").getElementsByTagName("button");
      for (var b = 0; b < buttons.length; b++) {
        buttons[b].onclick = function () {
          request("/api/shop/purchase", {
            method: "POST",
            json: { packageId: this.getAttribute("data-pack"), returnPath: "/ios12/shop.html" }
          }).then(function (pay) {
            if (pay.data && pay.data.url) location.href = pay.data.url;
            else throw new Error((pay.data && pay.data.message) || "Acquisto non disponibile.");
          }).catch(showError);
        };
      }
    }).catch(showError);
  }

  function marketPage() {
    requireAuth().then(function () {
      return rest("market_listings?select=id,title,description,price_cents,status,seller_name&order=created_at.desc&limit=40");
    }).then(function (res) {
      var rows = res.data || [];
      var html = "<h1>Market</h1>";
      html += '<div class="card"><label for="title">Titolo</label><input id="title"><label for="price">Prezzo €</label><input id="price"><label for="desc">Descrizione</label><textarea id="desc"></textarea><label for="phone">Telefono</label><input id="phone"><label for="handover">Ritiro</label><select id="handover"><option value="sede">In sede</option><option value="diretto">Diretto</option></select><button id="publish" type="button">Pubblica</button></div>';
      for (var i = 0; i < rows.length; i++) {
        var price = rows[i].price_cents != null ? (Number(rows[i].price_cents) / 100).toFixed(2) : "";
        html += '<div class="card"><p><strong>' + esc(rows[i].title) + "</strong></p><p>" + esc(rows[i].description || "") + "</p><p>" + esc(price) + " € · " + esc(rows[i].seller_name || "") + "</p></div>";
      }
      $("app").innerHTML = html;
      $("publish").onclick = function () {
        request("/api/dashboard/market", {
          method: "POST",
          json: {
            title: $("title").value,
            description: $("desc").value,
            price: $("price").value,
            phone: $("phone").value,
            email: member.email || "",
            handover: $("handover").value
          }
        }).then(function (saved) {
          if (!saved.ok) throw new Error((saved.data && saved.data.message) || "Pubblicazione non riuscita.");
          marketPage();
        }).catch(showError);
      };
    }).catch(showError);
  }

  function bandPage() {
    requireAuth().then(function () {
      return request("/api/bands");
    }).then(function (res) {
      var rows = (res.data && (res.data.bands || res.data.items)) || [];
      if (Object.prototype.toString.call(res.data) === "[object Array]") rows = res.data;
      var html = "<h1>Band</h1>";
      html += '<div class="card"><label for="band-name">Nuova band</label><input id="band-name"><button id="create-band" type="button">Crea</button></div>';
      if (!rows.length) html += '<p class="muted">Nessuna band.</p>';
      for (var i = 0; i < rows.length; i++) {
        html += '<div class="card"><p>' + esc(rows[i].name || rows[i].band_name || "Band") + "</p></div>";
      }
      $("app").innerHTML = html;
      $("create-band").onclick = function () {
        request("/api/bands", { method: "POST", json: { name: $("band-name").value } })
          .then(function (saved) {
            if (!saved.ok) throw new Error((saved.data && saved.data.message) || "Creazione non riuscita.");
            bandPage();
          }).catch(showError);
      };
    }).catch(showError);
  }

  function impostazioniPage() {
    requireAuth().then(function () {
      $("app").innerHTML =
        "<h1>Impostazioni</h1>" +
        '<div class="card"><p>' + esc(member.first_name) + " " + esc(member.last_name) + "</p><p>" + esc(member.email || "") + "</p>" +
        '<label for="phone">Telefono</label><input id="phone" value="' + esc(member.phone || "") + '">' +
        '<label for="tax">Codice fiscale</label><input id="tax" value="' + esc(member.tax_code || "") + '">' +
        '<button id="save" type="button">Salva</button> <button id="logout" type="button" class="secondary">Esci</button>' +
        '<p id="msg" class="muted"></p></div>';
      $("save").onclick = function () {
        request(cfg.url + "/rest/v1/members?id=eq." + encodeURIComponent(member.id), {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          json: { phone: $("phone").value, tax_code: $("tax").value }
        }).then(function (res) {
          $("msg").className = res.ok ? "ok" : "err";
          text($("msg"), res.ok ? "Salvato." : "Salvataggio non riuscito.");
        }).catch(showError);
      };
      $("logout").onclick = function () {
        request("/api/ios12/logout", { method: "POST", auth: false }).then(function () {
          saveSession(null);
          location.href = "/ios12/login.html";
        });
      };
    }).catch(showError);
  }

  var current = page();
  if (current === "login") loginPage();
  else if (current === "home") homePage();
  else if (current === "prenota") prenotaPage();
  else if (current === "mie") miePage();
  else if (current === "rette") rettePage();
  else if (current === "shop") shopPage();
  else if (current === "market") marketPage();
  else if (current === "band") bandPage();
  else if (current === "impostazioni") impostazioniPage();
})();
