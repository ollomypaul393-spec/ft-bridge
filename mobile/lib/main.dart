import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'config.dart';
import 'i18n.dart';
import 'screens.dart';
import 'state.dart';
import 'ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle(statusBarColor: co.nav, statusBarIconBrightness: Brightness.light));
  runApp(const CustomerApp());
}

class CustomerApp extends StatefulWidget {
  const CustomerApp({super.key});
  @override
  State<CustomerApp> createState() => _CustomerAppState();
}

class _CustomerAppState extends State<CustomerApp> {
  final AppState s = AppState();
  final AppLinks _links = AppLinks();
  StreamSubscription<Uri>? _sub;
  final Set<String> _seen = {};
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    s.init();
    _sub = _links.uriLinkStream.listen(_onLink, onError: (_) {});
    // keep the screen fresh while the app is open
    _tick = Timer.periodic(const Duration(seconds: 60), (_) {
      if (s.signedIn) s.refresh();
    });
  }

  /// ftcustomer://login?code=…  (after Google sign-in in the browser)
  /// ftcustomer://claim?pub=…   (from the receipt page: links the customer's orders)
  void _onLink(Uri u) {
    final key = u.toString();
    if (_seen.contains(key)) return;
    _seen.add(key);
    if (u.host == 'login') {
      final code = u.queryParameters['code'] ?? '';
      if (code.isNotEmpty) s.signInWithCode(code);
    } else if (u.host == 'claim') {
      final pub = u.queryParameters['pub'] ?? '';
      if (pub.isNotEmpty) s.claim(pub);
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: s,
      builder: (context, _) {
        Widget home;
        if (s.booting) {
          home = _Splash(text: t('loading'));
        } else if (!s.signedIn) {
          home = SignInScreen(s);
        } else if (s.me == null) {
          home = _Splash(text: s.syncing ? t('waking') : t('offline'), retry: s.syncing ? null : s.refresh);
        } else if (!s.linked) {
          home = LinkScreen(s);
        } else {
          home = Shell(s);
        }
        return MaterialApp(
          title: co.brand,
          debugShowCheckedModeBanner: false,
          theme: ThemeData(
            useMaterial3: true,
            colorScheme: ColorScheme.fromSeed(seedColor: co.nav2, primary: co.nav, secondary: co.accent),
            scaffoldBackgroundColor: co.bg,
          ),
          home: home,
        );
      },
    );
  }
}

class _Splash extends StatelessWidget {
  final String text;
  final Future<void> Function()? retry;
  const _Splash({required this.text, this.retry});
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: heroBox(),
        width: double.infinity,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          const Logo(size: 140, full: true),
          const SizedBox(height: 28),
          if (retry == null) CircularProgressIndicator(color: co.accent),
          const SizedBox(height: 16),
          Text(text, style: const TextStyle(color: Colors.white70)),
          if (retry != null) Padding(padding: const EdgeInsets.only(top: 14), child: FilledButton(style: bigButton(), onPressed: retry, child: Text(t('tryAgain')))),
        ]),
      ),
    );
  }
}
