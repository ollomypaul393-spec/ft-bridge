import 'dart:async';
import 'dart:convert';
import 'dart:ui' show PlatformDispatcher;
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'config.dart';
import 'i18n.dart';

/// Everything the app knows. It is saved on the phone, so the app opens instantly with the last
/// orders even while the shop server is asleep, and then updates quietly in the background.
class AppState extends ChangeNotifier {
  final Api api = Api();
  Map<String, dynamic>? me;
  List<Map<String, dynamic>> orders = [];
  bool booting = true;
  bool syncing = false;
  String status = '';
  String pendingClaim = '';
  SharedPreferences? _p;

  String get _k => 'ftapp-${co.id}';
  bool get signedIn => api.token.isNotEmpty;
  Map<String, dynamic>? get customer => me?['customer'] as Map<String, dynamic>?;
  bool get linked => customer != null;

  Future<void> init() async {
    _p = await SharedPreferences.getInstance();
    api.token = _p!.getString('$_k-token') ?? '';
    lang = _p!.getString('$_k-lang') ?? (PlatformDispatcher.instance.locale.languageCode == 'sw' ? 'sw' : 'en');
    final cached = _p!.getString('$_k-cache');
    if (cached != null && api.token.isNotEmpty) {
      try {
        final j = jsonDecode(cached) as Map<String, dynamic>;
        me = (j['me'] as Map?)?.cast<String, dynamic>();
        orders = ((j['orders'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
      } catch (_) {}
    }
    booting = false;
    notifyListeners();
    if (signedIn) refresh();
  }

  Future<void> _save() async {
    await _p?.setString('$_k-cache', jsonEncode({'me': me, 'orders': orders, 'at': DateTime.now().millisecondsSinceEpoch}));
  }

  Future<void> setLang(String l) async {
    lang = l;
    await _p?.setString('$_k-lang', l);
    notifyListeners();
    if (linked) {
      try {
        await api.post('/api/c/profile', {'lang': l});
      } catch (_) {}
    }
  }

  Future<void> signInWithCode(String code) async {
    status = t('signingIn');
    notifyListeners();
    try {
      final j = await _retry(() => api.post('/api/c/app/exchange', {'code': code}));
      api.token = (j['token'] ?? '').toString();
      await _p?.setString('$_k-token', api.token);
      status = '';
      await refresh();
    } on ApiError catch (e) {
      status = e.message;
      notifyListeners();
    }
  }

  Future<void> signOut() async {
    try {
      await api.post('/api/c/signout');
    } catch (_) {}
    api.token = '';
    me = null;
    orders = [];
    await _p?.remove('$_k-token');
    await _p?.remove('$_k-cache');
    notifyListeners();
  }

  /// Keeps trying while the server wakes up (up to about 3 minutes).
  Future<Map<String, dynamic>> _retry(Future<Map<String, dynamic>> Function() f) async {
    var wait = 3;
    for (var n = 0;; n++) {
      try {
        return await f();
      } on ApiError catch (e) {
        if (!e.waking || n > 25) rethrow;
        await Future.delayed(Duration(seconds: wait));
        if (wait < 8) wait++;
      }
    }
  }

  bool _busy = false;
  Future<void> refresh() async {
    if (_busy || !signedIn) return;
    _busy = true;
    syncing = true;
    notifyListeners();
    try {
      final m = await _retry(() => api.get('/api/c/me'));
      me = m;
      final pl = (m['profile'] as Map?)?['lang'];
      if (pl is String && (pl == 'en' || pl == 'sw') && pl != lang) {
        lang = pl;
        await _p?.setString('$_k-lang', pl);
      }
      if (pendingClaim.isNotEmpty) {
        final c = pendingClaim;
        pendingClaim = '';
        try {
          await api.post('/api/c/link', {'pub': c});
          me = await api.get('/api/c/me');
          status = t('linked');
        } catch (_) {}
      }
      if (linked) {
        final o = await _retry(() => api.get('/api/c/orders'));
        orders = ((o['orders'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
      }
      await _save();
    } on ApiError catch (e) {
      if (e.status == 401) {
        api.token = '';
        await _p?.remove('$_k-token');
        await _p?.remove('$_k-cache');
        me = null;
        orders = [];
      }
    } finally {
      _busy = false;
      syncing = false;
      notifyListeners();
    }
  }

  Future<void> claim(String pub) async {
    pendingClaim = pub;
    if (signedIn) await refresh();
  }

  Future<String?> link(String ticket, String phone) async {
    try {
      await _retry(() => api.post('/api/c/link', {'ticket': ticket, 'phone': phone}));
      await refresh();
      return null;
    } on ApiError catch (e) {
      return e.message;
    }
  }

  Future<String?> action(String path, Map<String, dynamic> body, {bool reload = true}) async {
    try {
      await _retry(() => api.post(path, body));
      if (reload) await refresh();
      return null;
    } on ApiError catch (e) {
      return e.message;
    }
  }
}
