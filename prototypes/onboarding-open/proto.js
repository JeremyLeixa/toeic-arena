// Proto onboarding ouvert : trois ordres possibles, parcourus au clic. Aucun appel réseau, aucune donnée réelle.
var LOGO = "../logo/nib-sword/verse-arena-symbol-gold.svg";
var state = { entry: "lambda", mode: "dark", pos: { A: 0, B: 0, C: 0 } };

// ── Écrans (HTML). `n` = action « suivant ». Onboarding en français, tutoiement ; scan et rapport en anglais.
var S = {
  // A : scan d'abord, sans rien demander
  landScan: function (e) {
    var inv = e === "invite";
    return scr(
      logo() + '<div class="brand">Verse Arena</div>' +
      (inv ? card("tint", "Invitation", "Jérémy L. t'invite dans <b>4ESGI</b>.<br><em>Tu rejoindras la classe à la création de ton compte.</em>") : "") +
      "<h2>Où en es-tu au TOEIC ?</h2>" +
      "<p>Un test de 5 minutes, sans inscription. Ton niveau estimé et ton plan d'entraînement à la fin.</p>" +
      '<div class="pills"><span>5 min</span><span>Sans inscription</span><span>Questions en anglais</span></div>' +
      btn1("Commencer le test") +
      '<div class="links">' + lnk("J'ai déjà un compte", "login") + (inv ? "" : lnk("J'ai un code de classe", "code")) + "</div>" +
      '<div class="links">' + lnk("Accès formateur", null, true) + "</div>");
  },
  // B : deux portes dès l'accueil
  landDoors: function (e) {
    var inv = e === "invite";
    return scr(
      logo() + '<div class="brand">Verse Arena</div>' +
      "<p>Entraîne-toi. Grimpe au classement.<br>Décroche ton TOEIC.</p>" +
      (inv ? card("tint", "Invitation", "Jérémy L. t'invite dans <b>4ESGI</b>.") : "") +
      (inv ? btn1("Rejoindre 4ESGI") : btn1("Je m'entraîne seul") + btn2("Mon formateur m'a donné un code", "code")) +
      '<div class="links">' + lnk("J'ai déjà un compte", "login") + lnk("Accès formateur", null, true) + "</div>");
  },
  // C : compte d'abord (schéma classique)
  landClassic: function (e) {
    var inv = e === "invite";
    return scr(
      logo() + '<div class="brand">Verse Arena</div>' +
      "<p>Entraîne-toi. Grimpe au classement.<br>Décroche ton TOEIC.</p>" +
      (inv ? card("tint", "Invitation", "Jérémy L. t'invite dans <b>4ESGI</b>.") : "") +
      btn1("Créer mon compte") + btn2("Me connecter", "login") +
      '<div class="links">' + lnk("Accès formateur", null, true) + "</div>");
  },
  code: function () {
    return scr(
      "<h2>Rejoins ta classe</h2><p>Entre le code donné par ton formateur.</p>" +
      lab("Code de classe") + inp("4esgi2627", "filled good") + '<div class="ok">✓ 4ESGI · Jérémy L.</div>' +
      btn1("Suivant") + '<div class="links">' + lnk("Je n'ai pas de code", "skip") + "</div>");
  },
  scanIntro: function () {
    return scr(
      "<h2>Le Battle Scan</h2>" +
      "<p>Une vingtaine de questions qui s'adaptent à ton niveau. À partir d'ici, tout est en anglais, comme le jour du TOEIC.</p>" +
      '<div class="pills"><span>5 min</span><span>Reprise possible</span></div>' + btn1("C'est parti"));
  },
  scanQ: function () {
    return scr(
      '<div class="prog"><i></i></div><div class="en">Battle Scan · Question 4</div>' +
      '<h2 style="font-size:17px;font-weight:600;line-height:1.45;margin-bottom:16px">The quarterly report must be submitted ______ Friday at the latest.</h2>' +
      opt("until") + opt("by") + opt("within") + opt("since") + btn1("Next"), true);
  },
  report: function () {
    return scr(
      '<div class="en">Battle Report</div><h2 class="gold">Your starting point</h2>' +
      '<div class="score">615</div><p class="small">Estimated TOEIC score · level B1+</p>' +
      '<div class="rows"><div>Listening <b>330</b></div><div>Reading <b>285</b></div><div>First target <b>Part 5 grammar</b></div></div>' +
      btn1("Keep my result"));
  },
  // Création du compte APRÈS le rapport (A et B). Le code de classe y est un champ facultatif.
  accountAfter: function (e, withCode) {
    var codeBlock = withCode
      ? card("tint", "Classe", "<b>4ESGI</b> · Jérémy L.<br><em>Ton formateur verra ta progression et tes scores.</em>")
      : '<button class="btn2" data-n style="font-size:13px">+ J\'ai un code de classe</button>';
    return scr(
      '<h2 class="gold">Garde ton résultat</h2><p>Crée ton compte : ton score et ta progression te suivent sur tous tes appareils.</p>' +
      lab("E-mail") + inp("camille@exemple.fr", "filled") + lab("Mot de passe") + inp("8 caractères minimum") +
      lab("Pseudo") + inp("Camille", "filled") + codeBlock +
      '<div class="chk">J\'accepte la politique de confidentialité. Données : e-mail, pseudo, scores, progression.</div>' +
      btn1("Créer mon compte") + '<div class="links">' + lnk("J'ai déjà un compte", "login") + "</div>", true);
  },
  // Création du compte AVANT tout (C)
  accountFirst: function () {
    return scr(
      "<h2>Crée ton compte</h2><p>Quelques secondes, puis on mesure ton niveau.</p>" +
      lab("E-mail") + inp("camille@exemple.fr", "filled") + lab("Mot de passe") + inp("8 caractères minimum") +
      lab("Pseudo") + inp("Camille", "filled") +
      '<div class="chk">J\'accepte la politique de confidentialité. Données : e-mail, pseudo, scores, progression.</div>' +
      btn1("Créer mon compte"), true);
  },
  // Vérification de l'e-mail (B) : le compte existe déjà, le résultat est sauvé. Cet écran attend le clic sur le lien
  // et avance tout seul quand l'onglet le détecte ; le bouton du proto simule ce clic.
  verify: function () {
    return scr(
      '<h2 class="gold">Vérifie ta boîte mail</h2>' +
      "<p>On vient d'envoyer un lien à<br><b style=\"color:var(--t1)\">camille@exemple.fr</b></p>" +
      card("", "Ton résultat est déjà enregistré", "Clique sur le lien du mail pour confirmer ton adresse. Cette page s'ouvrira toute seule dès que c'est fait.") +
      '<div class="pills"><span>En attente de confirmation…</span></div>' +
      '<button class="btn1" data-n data-confirm>(proto) J\'ai cliqué sur le lien</button>' +
      '<button class="btn2" data-n data-later>Continuer, je confirmerai plus tard</button>' +
      '<div class="links">' + lnk("Renvoyer le mail", null) + lnk("Changer d'adresse", null) + "</div>" +
      '<p class="small" style="margin-top:14px">Rien reçu ? Regarde dans les spams. Expéditeur : no-reply@verse-arena.fr</p>');
  },
  codeOptional: function (e) {
    return scr(
      "<h2>Tu as un code de classe ?</h2><p>Ton formateur te l'a donné. Sinon, passe : tu pourras l'ajouter plus tard dans ton profil.</p>" +
      lab("Code de classe") + (e === "invite" ? inp("4esgi2627", "filled good") + '<div class="ok">✓ 4ESGI · Jérémy L.</div>' : inp("Code de ton formateur")) +
      btn1(e === "invite" ? "Rejoindre la classe" : "Valider") + btn2("Passer cette étape"));
  },
  home: function (e, inClass, v) {
    var later = v === "B" && state.later;
    return scr(
      '<div class="en">Home</div><h2 style="margin-bottom:12px">Welcome, Camille</h2>' +
      (later ? '<div class="card warn"><div class="k">Confirm your email</div><div class="v">We sent a link to camille@exemple.fr. <em>Needed for Premium' + (inClass ? "" : " and to join a class") + '.</em></div><div class="links" style="justify-content:flex-start;margin:4px 0 -4px -6px">' + lnk("Resend", null) + lnk("Change address", null) + "</div></div>" : "") +
      tile("1", "First Quest", "Part 5 grammar · 10 questions") +
      tile("D", "Daily Challenge", "5 questions · today") +
      (inClass ? card("", "League · 4ESGI", "You enter the league this week.") : card("", "Train on your own", "Free modules are open. <em>Add a class code or go Premium for everything.</em>")) +
      '<div class="tabs"><span class="on">Home</span><span>Train</span><span>Games</span><span>League</span><span>Profile</span></div>', true);
  },
  login: function () {
    return scr(
      "<h2>Content de te revoir</h2><p>Connecte-toi avec ton e-mail.</p>" +
      lab("E-mail") + inp("camille@exemple.fr", "filled") + lab("Mot de passe") + inp("••••••••", "filled") + btn1("Me connecter") +
      '<div class="links">' + lnk("Mot de passe oublié", null) + "</div>" +
      '<div class="or">ancien compte</div>' +
      '<button class="btn2" style="font-size:13px">Je me connectais avec mon prénom et un code de classe</button>');
  }
};

// ── Parcours : liste d'écrans par variante et par arrivée. `q:true` marque la première question.
function flow(v, e) {
  var inv = e === "invite";
  if (e === "back") return [["login"], ["home", true]];
  if (v === "A") return [["landScan"], ["scanIntro"], ["scanQ", null, true], ["report"], ["accountAfter", inv], ["home", inv]];
  if (v === "B") return inv
    ? [["landDoors"], ["scanIntro"], ["scanQ", null, true], ["report"], ["accountAfter", true], ["verify"], ["home", true]]
    : [["landDoors"], ["scanIntro"], ["scanQ", null, true], ["report"], ["accountAfter", false], ["verify"], ["home", false]];
  return [["landClassic"], ["accountFirst"], ["codeOptional"], ["scanIntro"], ["scanQ", null, true], ["report"], ["home", inv]];
}
var NAMES = { landScan: "Accueil", landDoors: "Accueil", landClassic: "Accueil", code: "Code", scanIntro: "Scan", scanQ: "1re question", report: "Rapport", accountAfter: "Compte", accountFirst: "Compte", verify: "Vérif e-mail", codeOptional: "Code ?", home: "Home", login: "Connexion" };
var VAR = {
  A: { t: "A · Le test d'abord", s: "Une seule action à l'accueil. Le compte et le code arrivent après le rapport.",
       m: "<b>Avant la 1re question :</b> 2 clics, 0 champ.<br><b>Code de classe :</b> champ facultatif à la création du compte, ou prérempli par le lien.<br><span class='ok'>+ Le plus court pour un lambda ; RGPD : rien avant le compte.</span><br><span class='ko'>− Un étudiant en salle ne voit pas tout de suite où mettre son code.</span>" },
  B: { t: "B · Deux portes (retenue) + vérif e-mail", s: "L'accueil sépare « seul » et « avec un formateur ». Lien de confirmation après le compte.",
       m: "<b>Avant la 1re question :</b> 2 clics, 0 champ (seul) · 3 clics, 1 champ (code).<br><b>Code de classe :</b> porte dédiée dès l'accueil.<br><span class='ok'>+ Chacun se reconnaît : ni le lambda ni l'étudiant ne doute.</span><br><span class='ko'>− Un choix de plus sur le premier écran.</span>" },
  C: { t: "C · Compte d'abord", s: "Le schéma classique façon Quizlet : inscription, code facultatif, puis le test.",
       m: "<b>Avant la 1re question :</b> 5 clics, 3 champs.<br><b>Code de classe :</b> écran facultatif juste après l'inscription.<br><span class='ok'>+ Familier ; identité posée dès le début (plus simple côté accès).</span><br><span class='ko'>− E-mail demandé avant toute valeur, alors que l'entonnoir actuel perd déjà l'essentiel entre le prénom et le scan.</span>" }
};

// ── Petits gabarits
function scr(h, topAligned) { return '<div class="scr' + (topAligned ? " topal" : "") + '">' + h + "</div>"; }
function logo() { return '<img class="logo" src="' + LOGO + '" alt=""/>'; }
function btn1(t) { return '<button class="btn1" data-n>' + t + "</button>"; }
function btn2(t, go) { return '<button class="btn2" ' + (go ? 'data-go="' + go + '"' : "data-n") + ">" + t + "</button>"; }
function lnk(t, go, mute) { return '<button class="lnk' + (mute ? " mute" : "") + '"' + (go ? ' data-go="' + go + '"' : "") + ">" + t + "</button>"; }
function lab(t) { return '<label class="lab">' + t + "</label>"; }
function inp(t, c) { return '<div class="inp ' + (c || "") + '">' + t + "</div>"; }
function opt(t) { return '<button class="opt" data-n>' + t + "</button>"; }
function card(c, k, v) { return '<div class="card ' + c + '"><div class="k">' + k + '</div><div class="v">' + v + "</div></div>"; }
function tile(ic, t, d, lock) { return '<div class="tile' + (lock ? " lock" : "") + '"><div class="ic">' + ic + '</div><div><div class="tt">' + t + '</div><div class="ds">' + d + "</div></div></div>"; }

// ── Rendu du banc
function render() {
  var board = document.getElementById("board");
  board.innerHTML = ["A", "B", "C"].map(function (v) {
    var f = flow(v, state.entry), i = Math.min(state.pos[v], f.length - 1), step = f[i];
    var side = state.side && state.side[v];
    var html = side ? S[side](state.entry) : S[step[0]](state.entry, step[1], v);
    var trail = f.map(function (s, k) {
      return '<span data-v="' + v + '" data-k="' + k + '" class="' + (k === i && !side ? "cur" : "") + (s[2] ? " q" : "") + '">' + (k + 1) + ". " + NAMES[s[0]] + "</span>";
    }).join("");
    return '<div class="col"><h3>' + VAR[v].t + '</h3><div class="sub">' + VAR[v].s + '</div><div class="trail">' + trail +
      '</div><div class="phone th ' + (state.mode === "light" ? "light" : "") + '" data-v="' + v + '">' + html + '</div><div class="meta">' + VAR[v].m + "</div></div>";
  }).join("");
  renderAfter();
}
function renderAfter() {
  var th = '<div class="phone th ' + (state.mode === "light" ? "light" : "") + '">';
  var league = scr('<div class="mid"><div class="en">League</div><h2>Leagues are played in class</h2>' +
    "<p>Rankings run between classmates. Join a class with a code from your teacher to enter the league.</p>" +
    '<button class="btn1">Enter a class code</button></div>' +
    '<div class="tabs"><span>Home</span><span>Train</span><span>Games</span><span class="on">League</span><span>Profile</span></div>');
  var games = scr('<div class="en">Games</div><h2 style="margin-bottom:12px">Games</h2>' +
    tile("W", "Word Tavern", "15-question vocabulary quiz") + tile("M", "Mimic Hunt", "Spot the paraphrase") +
    tile("×", "Duel", "Needs a classmate · join a class to play", true) +
    '<p class="small" style="margin-top:6px">Variante : ne pas afficher la tuile Duel du tout.</p>' +
    '<div class="tabs"><span>Home</span><span>Train</span><span class="on">Games</span><span>League</span><span>Profile</span></div>', true);
  var join = scr('<div class="en">Profile</div><h2>Join a class</h2>' +
    "<p>Your account, your XP and your subscription stay the same.</p>" +
    lab("Class code") + inp("4esgi2627", "filled good") + '<div class="ok">✓ 4ESGI · Jérémy L.</div>' +
    card("tint", "What changes", "Your teacher will see your progress and scores.<br>You enter the class league.<br><em>You can leave the class at any time.</em>") +
    '<button class="btn1">Join 4ESGI</button><button class="btn2">Cancel</button>', true);
  var blocks = [
    ["Onglet League sans classe", "Pas de classement vide : une porte vers le code de classe.", league],
    ["Onglet Games sans classe", "Le Duel demande un adversaire de la classe : verrouillé avec sa raison, ou absent.", games],
    ["Rejoindre une classe plus tard", "Depuis le Profil. Le consentement « le formateur verra » est dit avant le clic.", join],
    ["La page ouverte par le lien du mail", "Souvent dans un autre navigateur que l'appli : elle confirme et renvoie, sans demander de se reconnecter.",
      scr(logo() + '<div class="brand">Verse Arena</div><h2 class="gold">Adresse confirmée ✓</h2>' +
        "<p>Merci Camille. Tu peux retourner sur l'appli : elle s'est déjà ouverte là où tu l'as laissée.</p>" +
        '<button class="btn1">Ouvrir Verse Arena</button><p class="small">Tu peux fermer cette page.</p>')]
  ];
  document.getElementById("afterBoard").innerHTML = blocks.map(function (b) {
    return '<div class="col"><h3>' + b[0] + '</h3><div class="sub">' + b[1] + "</div>" + th + b[2] + "</div></div>";
  }).join("");
}

// ── Interactions
document.addEventListener("click", function (ev) {
  var t = ev.target, bar = t.closest(".bar button"), ph = t.closest("#board .phone"), tr = t.closest(".trail span");
  if (bar) {
    if (bar.dataset.entry) state.entry = bar.dataset.entry;
    if (bar.dataset.mode) state.mode = bar.dataset.mode;
    state.pos = { A: 0, B: 0, C: 0 }; state.side = {};
    document.querySelectorAll(".bar button").forEach(function (b) {
      if (b.dataset.entry) b.classList.toggle("on", b.dataset.entry === state.entry);
      if (b.dataset.mode) b.classList.toggle("on", b.dataset.mode === state.mode);
    });
    return render();
  }
  if (tr) { state.pos[tr.dataset.v] = +tr.dataset.k; (state.side = state.side || {})[tr.dataset.v] = null; return render(); }
  if (!ph) return;
  var v = ph.dataset.v, go = t.closest("[data-go]"), nx = t.closest("[data-n]");
  state.side = state.side || {};
  if (go) {
    if (go.dataset.go === "skip") { state.side[v] = null; }
    else { state.side[v] = go.dataset.go; }
    return render();
  }
  if (nx) {
    if (t.closest("[data-later]")) state.later = true; else if (t.closest("[data-confirm]")) state.later = false;
    if (state.side[v]) { state.side[v] = null; if (state.pos[v] === 0) state.pos[v] = 1; return render(); }
    state.pos[v] = Math.min(state.pos[v] + 1, flow(v, state.entry).length - 1);
    return render();
  }
});
render();
