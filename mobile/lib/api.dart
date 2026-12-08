import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'config.dart';

class ApiError implements Exception {
  final int status;
  final String message;
  ApiError(this.status, this.message);
  bool get waking => status == 503 || status == 0;
  @override
  String toString() => message;
}

class Api {
  String token = '';

  Map<String, String> get _headers => {
        'content-type': 'application/json',
        if (token.isNotEmpty) 'authorization': 'Bearer $token',
      };

  Future<Map<String, dynamic>> get(String path) => _send('GET', path, null);
  Future<Map<String, dynamic>> post(String path, [Map<String, dynamic>? body]) => _send('POST', path, body ?? {});

  Future<Map<String, dynamic>> _send(String method, String path, Map<String, dynamic>? body) async {
    final uri = Uri.parse(co.base + path);
    http.Response r;
    try {
      if (method == 'GET') {
        r = await http.get(uri, headers: _headers).timeout(const Duration(seconds: 70));
      } else {
        r = await http.post(uri, headers: _headers, body: jsonEncode(body)).timeout(const Duration(seconds: 70));
      }
    } on TimeoutException {
      throw ApiError(0, 'The shop server is waking up…');
    } catch (_) {
      throw ApiError(0, 'No internet connection');
    }
    // While Render wakes the server up it answers with its own page, not ours.
    final ct = r.headers['content-type'] ?? '';
    if (r.headers['x-ft-app'] != '1' || !ct.contains('json')) {
      throw ApiError(503, 'The shop server is waking up…');
    }
    Map<String, dynamic> j = {};
    try {
      final d = jsonDecode(utf8.decode(r.bodyBytes));
      if (d is Map<String, dynamic>) j = d;
    } catch (_) {}
    if (r.statusCode >= 400) {
      throw ApiError(r.statusCode, (j['error'] ?? 'Something went wrong').toString());
    }
    return j;
  }
}
