from flask import Flask, render_template, make_response, jsonify, request, session, redirect, url_for
from dotenv import load_dotenv
import os
import glob
import json
import math
import hashlib
import base64
import secrets
from urllib.parse import urlencode
import requests
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import threading
from werkzeug.middleware.proxy_fix import ProxyFix
load_dotenv()
import db

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)
app.secret_key = hashlib.sha256(f"session-{os.environ['ROBLOX_CLIENT_SECRET']}".encode()).hexdigest()
app.config.update(SESSION_COOKIE_SAMESITE="Lax", PERMANENT_SESSION_LIFETIME=timedelta(days=30))

countries = json.load(open(os.path.join(os.path.dirname(__file__), "countries.json")))

diffs = [(9, "Insane"), (10, "Extreme"), (11, "Terrifying"), (12, "Catastrophic"), (13, "Horrific"), (14, "Unreal"), (999, "Nil")]
player_sorts = [("xp", "Level/XP"), ("completions", "SCs Beaten"), ("packs", "Packs Completed"), ("hardest", "Hardest Tower")] + [(f"most-{name.lower()}", f"{name} Towers") for limit, name in diffs[:6]]

def diff_name(d):
    return next(name for limit, name in diffs if d < limit)

@app.after_request
def cache_headers(response):
    if request.path.startswith("/static/") or request.path == "/favicon.ico":
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if "v" in request.args else "public, max-age=86400"
    elif "Cache-Control" not in response.headers:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    return response

@app.context_processor
def static_urls():
    def static_v(name):
        return f"/static/{name}?v={int(os.path.getmtime(os.path.join(app.static_folder, name)))}"
    user = session.get("user")
    profile = user["id"] if user and user["id"] in data["player_by_id"] else None
    js_modules = {f"/static/{path}": static_v(path) for path in sorted(os.path.relpath(f, app.static_folder) for f in glob.glob(os.path.join(app.static_folder, "js", "**", "*.js"), recursive=True))}
    return {"static_v": static_v, "js_modules": js_modules, "user": user, "profile": profile, "nav_pages": ["Home", "Towers", "Leaderboard", "Packs", "SCoTW"]}

@app.route("/favicon.ico")
def favicon():
    return app.send_static_file("images/sclp.png")

def parse_packs(raw, tower_by_id):
    packs = []
    for pack in raw:
        base_scores = [tower_by_id[tid]["xp"] for tid in pack["towers"] if tid in tower_by_id]
        n = len(base_scores)

        if n > 0:
            power_mean = pow(sum(pow(score, 1.5) for score in base_scores) / n, 1 / 1.5)
            final_xp = math.floor(power_mean * (1.0 + (n - 3) * 0.10))
        else:
            final_xp = 0
        packs.append({"id": pack["id"], "name": pack["name"], "towers": pack["towers"], "xp": final_xp})
    return sorted(packs, key=lambda p: p["xp"])

tower_fields = ["id", "name", "difficulty", "rank", "xp", "places", "place_link", "creators", "quality", "length", "alternate_names", "previous_names", "checkable"]

def load_enjoyability(tower_id=None):
    rows = db.query("select tower_id, round(avg(rating), 1)::float8 as enjoyability, count(*)::int as votes from enjoyability where %s::int is null or tower_id = %s group by tower_id", (tower_id, tower_id))
    return {r["tower_id"]: {"enjoyability": r["enjoyability"], "votes": r["votes"]} for r in rows}

def my_ratings(user):
    rows = db.query("select tower_id, rating from enjoyability where user_id = %s", (int(user["id"]),)) if user else []
    return {r["tower_id"]: r["rating"] for r in rows}

def load_places():
    places = {}
    for r in db.query("select tower_id, game, detail from tower_places order by tower_id, position"):
        places.setdefault(r["tower_id"], []).append([r["game"] or "", r["detail"]])
    return places

def load_db():
    return (
        [{"id": str(r["user_id"]), "username": r["username"], "nationality": r["nationality"], "completions": r["completions"]} for r in db.query("select p.username, p.user_id, p.nationality, coalesce(array_agg(c.tower_id) filter (where c.tower_id is not null), '{}') as completions from players p left join completions c using (user_id) group by p.user_id order by p.user_id")],
        db.query("select id, name, difficulty::float8 as difficulty, place_link, quality, length, creators, alternate_names, previous_names, cardinality(badges) > 0 as checkable from towers where removed_at is null"),
        db.query("select abbr, name, link from games order by lower(abbr)"),
        db.query("select user_id::text as id, sum(tickets)::int as points from scotw_awards group by user_id"),
        [{"id": str(p["id"]), "name": p["name"], "towers": p["tower_ids"]} for p in db.query("select id, name, tower_ids from packs")],
        load_places(),
    )

def level_info(xp):
    level = 0
    need = 175
    while xp >= need:
        xp -= need
        level += 1
        need = 150 + 25 * (level + 1) ** 2
    return level, xp, need

def build():
    players, towers, games, scotw_points, raw_packs, places = load_db()

    for tower in towers:
        tower["xp"] = math.floor(3 ** round(tower["difficulty"] - 8, 2) * 100)
        tower["places"] = places.get(tower["id"], [])
        if tower["place_link"]:
            tower["places"].append(["Place", ""])
    towers.sort(key=lambda t: (-t["difficulty"], -t["id"]))
    for rank, tower in enumerate(towers, 1):
        tower["rank"] = rank
    tower_by_id = {t["id"]: t for t in towers}

    packs = parse_packs(raw_packs, tower_by_id)
    for pack in packs:
        scores = [round(tower_by_id[tid]["difficulty"] * 100) for tid in pack["towers"] if tid in tower_by_id]
        pack["hardest"] = max(scores, default=0) / 100
        pack["avg_diff"] = sum(scores) / len(scores) / 100 if scores else 0
    for rank, pack in enumerate(sorted(packs, key=lambda p: -p["xp"]), 1):
        pack["rank"] = rank

    diff_totals = {}
    for tower in towers:
        diff = diff_name(tower["difficulty"])
        diff_totals[diff] = diff_totals.get(diff, 0) + 1

    for player in players:
        done = set(player["completions"])
        owned = [tower_by_id[tid] for tid in done if tid in tower_by_id]
        finished = [pack for pack in packs if pack["towers"] and done.issuperset(pack["towers"])]
        counts = {name: 0 for limit, name in diffs}
        for tower in owned:
            counts[diff_name(tower["difficulty"])] += 1
        player["completions"] = list(done)
        player["owned"] = sorted((t["id"] for t in owned), key=lambda tid: tower_by_id[tid]["rank"])
        player["sc"] = len(done)
        player["pack_count"] = len(finished)
        player["packs"] = [pack["id"] for pack in finished]
        player["hardest"] = max((t["difficulty"] for t in owned), default=0)
        player["diff_counts"] = list(counts.values())
        player["total_xp"] = sum(t["xp"] for t in owned) + sum(pack["xp"] for pack in finished)
        player["level"], player["level_xp"], player["level_need"] = level_info(player["total_xp"])

    players.sort(key=lambda p: p["total_xp"], reverse=True)
    for rank, player in enumerate(players, 1):
        player["rank"] = rank if player["total_xp"] else None

    victor_ids = {"tower": {tid: [] for tid in tower_by_id}, "pack": {p["id"]: [] for p in packs}}
    for player in players:
        for tid in player["owned"]:
            victor_ids["tower"][tid].append(player["id"])
        for pid in player["packs"]:
            victor_ids["pack"][pid].append(player["id"])
    for tower in towers:
        tower["victors"] = len(victor_ids["tower"][tower["id"]])
    for pack in packs:
        pack["victors"] = len(victor_ids["pack"][pack["id"]])

    stable = {
        "towers": [{key: tower[key] for key in tower_fields if key in tower} for tower in towers],
        "games": games,
        "packs": [{key: value for key, value in pack.items() if key != "victors"} for pack in packs],
        "diff_totals": diff_totals,
    }
    volatile = {
        "players": [{key: value for key, value in player.items() if key not in ("completions", "owned", "packs")} for player in players],
        "victor_counts": {"tower": {t["id"]: t["victors"] for t in towers}, "pack": {p["id"]: p["victors"] for p in packs}},
    }
    script = "".join(f"{name}={json.dumps(value, separators=(',', ':'), ensure_ascii=False)};" for name, value in stable.items())
    players_script = "".join(f"{name}={json.dumps(value, separators=(',', ':'), ensure_ascii=False)};" for name, value in volatile.items())
    player_json = {p["id"]: json.dumps({"towers": p["owned"], "packs": p["packs"]}, separators=(",", ":")) for p in players}
    victor_json = {kind: {str(key): json.dumps(ids, separators=(",", ":")) for key, ids in table.items()} for kind, table in victor_ids.items()}

    return {
        "players": players,
        "player_by_id": {p["id"]: p for p in players},
        "towers": towers,
        "packs": packs,
        "scotw_points": scotw_points,
        "script": script,
        "players_script": players_script,
        "player_json": player_json,
        "victor_json": victor_json,
        "version": hashlib.md5(script.encode()).hexdigest()[:12],
        "players_version": hashlib.md5((players_script + "".join(player_json.values())).encode()).hexdigest()[:12],
    }

build_lock = threading.Lock()

def refresh():
    global data
    with build_lock:
        data = build()

for attempt in range(5):
    try:
        refresh()
        break
    except Exception as e:
        print(f"startup build error (attempt {attempt + 1}): {e}")
        if attempt == 4:
            raise
        time.sleep(10)

def refresh_loop():
    while True:
        time.sleep(60)
        try:
            refresh()
        except Exception as e:
            print(f"refresh error: {e}")

threading.Thread(target=refresh_loop, daemon=True).start()

db.query("alter table players add column if not exists badges_checked_at timestamptz")
check_hits = {}

def check_wait(key):
    now = time.time()
    check_hits[key] = [t for t in check_hits.get(key, []) if now - t < 600]
    return 600 - (now - check_hits[key][0]) if len(check_hits[key]) >= 2 else 0

def badge_map():
    return {badge: tower["id"] for tower in db.query("select id, badges from towers where removed_at is null") for badge in tower["badges"]}

def fetch_badges(user_id, badge_ids):
    response = requests.post("https://api.towerstats.com/api/badges", json={"id": user_id, "badges": badge_ids}, headers={"apiKey": os.getenv("TOWERSTATS_KEY")}, timeout=50).json()
    if isinstance(response, list):
        return response, None
    return None, {"private": "private", "rate_limited": "busy"}.get(response.get("error"), "error")

def add_completions(user_id, tower_ids):
    return db.query("insert into completions (user_id, tower_id, completed_at) select %s, unnest(%s::int[]), now() on conflict do nothing returning tower_id", (user_id, list(tower_ids)))

def recheck_loop():
    while True:
        start = time.time()
        total = 1
        try:
            player = db.query("select user_id, (select count(*) from players) as total from players order by badges_checked_at nulls first, user_id limit 1")[0]
            total = player["total"]
            badges = badge_map()
            response, error = fetch_badges(player["user_id"], list(badges))
            if not error:
                add_completions(player["user_id"], {badges[int(badge[0])] for badge in response})
            if error != "busy":
                db.query("update players set badges_checked_at = now() where user_id = %s", (player["user_id"],))
        except Exception as e:
            print(f"badge recheck error: {e}")
        time.sleep(max(1, 86400 / total - (time.time() - start)))

threading.Thread(target=recheck_loop, daemon=True).start()

def refresh_names_loop():
    while True:
        try:
            ids = [row["user_id"] for row in db.query("select user_id from players order by name_checked_at nulls first, user_id limit 300")]
            for i in range(0, len(ids), 100):
                batch = ids[i:i + 100]
                response = requests.post("https://users.roblox.com/v1/users", json={"userIds": batch, "excludeBannedUsers": False}, timeout=10)
                if response.status_code != 200:
                    break
                names = {user["id"]: user["name"] for user in response.json().get("data", [])}
                db.query("update players p set username = coalesce(v.name, p.username), name_checked_at = now() from unnest(%s::bigint[], %s::text[]) as v(id, name) where p.user_id = v.id", (batch, [names.get(user_id) for user_id in batch]))
                time.sleep(2)
        except Exception as e:
            print(f"name refresh error: {e}")
        time.sleep(3600)

threading.Thread(target=refresh_names_loop, daemon=True).start()

def sync_user(user):
    if not user:
        return
    done = {r["tower_id"] for r in db.query("select tower_id from completions where user_id = %s", (int(user["id"]),))}
    player = data["player_by_id"].get(user["id"])
    if done != set(player["completions"] if player else ()):
        refresh()

@app.route("/tower_data")
def tower_data():
    ratings = load_enjoyability()
    return jsonify([{**t, **ratings.get(t["id"], {"enjoyability": None, "votes": 0})} for t in data["towers"]])

@app.route("/tower_data_csv")
def tower_data_csv():
    lines = ["difficulty,name"] + [f'{t["difficulty"]:.2f},{t["name"]}' for t in sorted(data["towers"], key=lambda t: t["difficulty"])]
    response = make_response("\n".join(lines))
    response.headers['Content-Type'] = 'text/csv'
    response.headers['Content-Disposition'] = 'attachment; filename=tower_data.csv'
    return response

cool_members = []
staff = []
roles = {}
role_colors = {}
avatars = {}

def load_avatars(names):
    ids = {user["id"]: user["requestedUsername"] for user in requests.post("https://users.roblox.com/v1/usernames/users", json={"usernames": names, "excludeBannedUsers": False}, timeout=10).json()["data"]}
    if not ids:
        return {}
    return {ids[uid]: url for uid, url in headshots(ids).items()}

def headshots(ids):
    thumbs = requests.get("https://thumbnails.roblox.com/v1/users/avatar-headshot", params={"userIds": ",".join(map(str, ids)), "size": "150x150", "format": "Png"}, timeout=10).json()["data"]
    return {thumb["targetId"]: thumb["imageUrl"] for thumb in thumbs if thumb["state"] == "Completed"}

def load_bot_data():
    global cool_members, staff, roles, role_colors, avatars
    try:
        cool_members = requests.get("http://127.0.0.1:8082/cool_members", timeout=5).json()
        staff = requests.get("http://127.0.0.1:8082/staff", timeout=5).json()
        avatars = load_avatars([name for group in staff for name in group["members"]])
    except (requests.exceptions.RequestException, KeyError):
        pass
    roles = {}
    for group in staff:
        for name in group["members"]:
            roles.setdefault(name, group["name"])
    role_colors = {group["name"]: group["color"] for group in staff}

def refresh_bot_data():
    while True:
        load_bot_data()
        time.sleep(300)

threading.Thread(target=refresh_bot_data, daemon=True).start()

def page_meta():
    meta = {"title": "SCLP Official", "description": "Soul Crushing Leaderboard Project"}
    user_value = request.args.get("u", "")
    tower_id = request.args.get("t", "")
    pack_id = request.args.get("pk", "")

    player = None
    if user_value:
        target = user_value.strip().lower()
        player = data["player_by_id"].get(target) or next((p for p in data["players"] if p["username"].lower() == target), None)
    tower = next((t for t in data["towers"] if str(t["id"]) == tower_id), None) if tower_id else None
    pack = next((p for p in data["packs"] if p["id"] == pack_id), None) if pack_id else None
    if player:
        meta["title"] = f'{player["username"]} - SCLP'
        meta["description"] = f'{"Rank #%d" % player["rank"] if player["rank"] else "Unranked"} | Level {player["level"]} | {player["total_xp"]:,} XP | {len(player["completions"])} SCs beaten'
    elif tower:
        meta["title"] = f'{tower["name"]} - SCLP'
        meta["description"] = f'{diff_name(tower["difficulty"])} ({tower["difficulty"]:g}) | Rank #{tower["rank"]} | {tower["victors"]} victors'
    elif pack:
        meta["title"] = f'{pack["name"]} - SCLP'
        meta["description"] = f'{len(pack["towers"])} towers | {pack["xp"]:,} bonus XP | {pack["victors"]} victors'
    return meta

@app.route("/")
def home():
    user = session.get("user")
    sync_user(user)
    player = data["player_by_id"].get(user["id"]) if user else None
    return render_template("index.html", js={"cool_members": cool_members, "staff": staff, "avatars": avatars, "roles": roles, "role_colors": role_colors, "scotw_points": data["scotw_points"], "diffs": diffs, "me": user, "countries": countries if user else {}, "my_country": player["nationality"] if player else None, "my_done": player["owned"] if player else [], "players_version": data["players_version"], "ratings": load_enjoyability(), "mine": my_ratings(user)}, version=data["version"], players_version=data["players_version"], diffs=diffs, player_sorts=player_sorts, meta=page_meta())

def cached(body, content_type, version):
    response = make_response(body)
    response.headers["Content-Type"] = content_type
    response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if request.args.get("v") == version else "no-store"
    return response

@app.route("/data.js")
def data_js():
    return cached(data["script"], "application/javascript; charset=utf-8", data["version"])

@app.route("/players.js")
def players_js():
    return cached(data["players_script"], "application/javascript; charset=utf-8", data["players_version"])

def cached_json(body):
    return cached(body or "null", "application/json", data["players_version"])

@app.route("/api/player/<player_id>.js")
def api_player(player_id):
    return cached_json(data["player_json"].get(player_id))

@app.route("/api/<kind>/<key>/victors.js")
def api_victors(kind, key):
    return cached_json(data["victor_json"].get(kind, {}).get(key))

@app.route("/login")
def login():
    verifier = secrets.token_urlsafe(64)
    state = secrets.token_urlsafe(16)
    session["oauth"] = {"state": state, "verifier": verifier}
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return redirect("https://apis.roblox.com/oauth/v1/authorize?" + urlencode({
        "client_id": os.getenv("ROBLOX_CLIENT_ID"),
        "redirect_uri": url_for("callback", _external=True),
        "scope": "openid profile",
        "response_type": "code",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }))

@app.route("/callback")
def callback():
    oauth = session.pop("oauth", None)
    code = request.args.get("code")
    if not oauth or not code or not secrets.compare_digest(request.args.get("state", ""), oauth["state"]):
        return redirect("/")
    try:
        token = requests.post("https://apis.roblox.com/oauth/v1/token", data={
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": url_for("callback", _external=True),
            "client_id": os.getenv("ROBLOX_CLIENT_ID"),
            "client_secret": os.getenv("ROBLOX_CLIENT_SECRET"),
            "code_verifier": oauth["verifier"],
        }, timeout=10)
        info = requests.get("https://apis.roblox.com/oauth/v1/userinfo", headers={"Authorization": f"Bearer {token.json()['access_token']}"}, timeout=10) if token.ok else None
        user = info.json() if info and info.ok else None
    except (requests.RequestException, KeyError, ValueError):
        user = None
    if not user:
        return redirect("/")
    session.permanent = True
    session["user"] = {"id": user["sub"], "name": user.get("preferred_username") or user["name"]}
    return redirect("/" if user["sub"] in data["player_by_id"] else "/?create")

@app.route("/enjoyability", methods=["POST"])
def set_enjoyability():
    user = session.get("user")
    if not user:
        return jsonify(error="Sign in to rate enjoyability."), 401
    body = request.get_json(silent=True) or {}
    tower_id, rating = body.get("tower_id"), body.get("rating")
    if type(tower_id) is not int or (rating is not None and (type(rating) is not int or not 0 <= rating <= 100)):
        return jsonify(error="Rating must be 0-100."), 400
    if rating is None:
        db.query("delete from enjoyability where user_id = %s and tower_id = %s", (int(user["id"]), tower_id))
    elif not db.query("insert into enjoyability (user_id, tower_id, rating) select c.user_id, c.tower_id, %s from completions c join towers t on t.id = c.tower_id where c.user_id = %s and c.tower_id = %s and t.removed_at is null on conflict (user_id, tower_id) do update set rating = excluded.rating, rated_at = now() returning 1", (rating, int(user["id"]), tower_id)):
        return jsonify(error="Beat this tower to rate it."), 403
    return jsonify(load_enjoyability(tower_id).get(tower_id, {"enjoyability": None, "votes": 0}))

@app.route("/check_tower", methods=["POST"])
def check_tower():
    user = session.get("user")
    if not user:
        return jsonify(status="error"), 401
    tower_id = (request.get_json(silent=True) or {}).get("tower_id")
    if type(tower_id) is not int:
        return jsonify(status="error"), 400
    user_id = int(user["id"])
    if not db.query("select 1 from players where user_id = %s", (user_id,)):
        return jsonify(status="noprofile")
    wait = check_wait(("check", user_id))
    if wait:
        return jsonify(status="wait", seconds=int(wait))
    tower_badges = [badge for badge, tower in badge_map().items() if tower == tower_id]
    if not tower_badges:
        return jsonify(status="nobadge")
    check_hits[("check", user_id)].append(time.time())
    try:
        response, error = fetch_badges(user_id, tower_badges)
    except (requests.RequestException, ValueError):
        error = "error"
    if error:
        if error == "busy":
            check_hits[("check", user_id)].pop()
        return jsonify(status=error)
    if not any(int(badge[0]) in tower_badges for badge in response):
        return jsonify(status="missing")
    return jsonify(status="added" if add_completions(user_id, [tower_id]) else "have")

@app.route("/create_profile", methods=["POST"])
def create_profile():
    user = session.get("user")
    if not user:
        return jsonify(status="error"), 401
    user_id = int(user["id"])
    result = {"status": "exists"}
    if not db.query("select 1 from players where user_id = %s", (user_id,)):
        wait = check_wait(("create", user_id))
        if wait:
            return jsonify(status="wait", seconds=int(wait))
        check_hits[("create", user_id)].append(time.time())
        badges = badge_map()
        try:
            response, error = fetch_badges(user_id, list(badges))
        except (requests.RequestException, ValueError):
            error = "error"
        if error:
            if error == "busy":
                check_hits[("create", user_id)].pop()
            return jsonify(status=error)
        db.query("insert into players (user_id, username, badges_checked_at) values (%s, %s, now()) on conflict do nothing", (user_id, user["name"]))
        add_completions(user_id, {badges[int(badge[0])] for badge in response})
        result = {"status": "created"}
    refresh()
    owned = data["player_by_id"][user["id"]]["owned"] if user["id"] in data["player_by_id"] else []
    result.update(towers=owned[:10], count=len(owned))
    return jsonify(result)

@app.route("/country", methods=["POST"])
def set_country():
    user = session.get("user")
    if not user:
        return jsonify(error="Sign in to set your country."), 401
    code = (request.get_json(silent=True) or {}).get("code")
    if code is not None and code not in countries:
        return jsonify(error="Invalid country."), 400
    if not db.query("update players set nationality = %s where user_id = %s returning 1", (code, int(user["id"]))):
        return jsonify(error="Create a profile first."), 403
    refresh()
    return jsonify(code=code)

@app.route("/pfp")
def pfp():
    user = session.get("user")
    try:
        url = user and headshots([user["id"]]).get(int(user["id"]))
    except (requests.RequestException, ValueError, KeyError):
        url = None
    if not url:
        return "", 404
    response = redirect(url)
    response.headers["Cache-Control"] = "private, max-age=86400"
    return response

@app.route("/logout")
def logout():
    session.pop("user", None)
    return redirect("/")

@app.route("/privacy-policy")
def privacy_policy():
    meta = {"title": "Privacy Policy - SCLP", "description": "Privacy Policy for sclp.pro"}
    return render_template("privacy_policy.html", meta=meta)

@app.route("/terms-of-service")
def terms_of_service():
    meta = {"title": "Terms of Service - SCLP", "description": "Terms of Service for sclp.pro"}
    return render_template("terms_of_service.html", meta=meta)

def next_scotw(after):
    local = after.astimezone(ZoneInfo("America/New_York"))
    days_left = (6 - local.weekday()) % 7
    check = (local + timedelta(days=days_left)).replace(hour=16, minute=0, second=0, microsecond=0)
    if check <= local:
        check += timedelta(days=7)
    return check.astimezone(timezone.utc)

scotw_cache = {"time": 0, "value": None}

def load_scotw():
    row = db.query("select tower_id, extract(epoch from started_at)::bigint as time from scotw_state")[0]
    return {"Tower": str(row["tower_id"]), "Time": str(row["time"])}

@app.route("/get_scotw")
def get_scotw():
    if time.time() - scotw_cache["time"] > 60:
        try:
            scotw = load_scotw()
            start = datetime.fromtimestamp(int(scotw['Time']), tz=timezone.utc)
            scotw_cache.update(time=time.time(), value={**scotw, "Target": int(next_scotw(start).timestamp())})
        except Exception:
            if scotw_cache["value"] is None:
                raise
    return jsonify(scotw_cache["value"])

if __name__ == "__main__":
    app.run(host="0.0.0.0", debug=False, port=5003)