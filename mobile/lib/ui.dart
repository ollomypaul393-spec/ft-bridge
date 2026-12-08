import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'config.dart';
import 'i18n.dart';

// ---------------- helpers ----------------
num numOf(dynamic v) => v is num ? v : (num.tryParse('${v ?? ''}') ?? 0);
String str(dynamic v) => v == null ? '' : '$v';

String money(dynamic n) {
  final v = numOf(n).round();
  final s = v.abs().toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(',');
    b.write(s[i]);
  }
  return 'TSh ${v < 0 ? '-' : ''}$b';
}

String plain(dynamic n) => money(n).replaceFirst('TSh ', '');

/// Today in Tanzania as yyyy-mm-dd.
String todayStr() {
  final d = DateTime.now().toUtc().add(const Duration(hours: 3));
  return _ymd(d);
}

String _ymd(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
String addDays(String ymd, int n) {
  final d = DateTime.tryParse('${ymd}T12:00:00') ?? DateTime.now();
  return _ymd(d.add(Duration(days: n)));
}

const _monEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const _monSw = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
const _dayEn = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _daySw = ['Jtt', 'Jnn', 'Jtn', 'Alh', 'Ijm', 'Jms', 'Jpi'];

String fmtD(String ymd) {
  final d = DateTime.tryParse('${ymd}T12:00:00');
  if (d == null) return ymd;
  final sw = lang == 'sw';
  return '${(sw ? _daySw : _dayEn)[d.weekday - 1]} ${d.day} ${(sw ? _monSw : _monEn)[d.month - 1]}';
}

String fmtMs(dynamic ms, {bool time = false}) {
  final v = numOf(ms).toInt();
  if (v <= 0) return '';
  final d = DateTime.fromMillisecondsSinceEpoch(v, isUtc: true).add(const Duration(hours: 3));
  final m = (lang == 'sw' ? _monSw : _monEn)[d.month - 1];
  if (!time) return '${d.day} $m ${d.year}';
  return '${d.day} $m, ${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

Future<void> openUrl(String url) async {
  try {
    await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {}
}

void toast(BuildContext context, String msg) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating));
}

// ---------------- order logic ----------------
bool isActive(Map<String, dynamic> o) => o['status'] != 'collected' && o['status'] != 'cancelled';
List<Map<String, dynamic>> itemsOf(Map<String, dynamic> o) => ((o['items'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
int nItems(Map<String, dynamic> o) => itemsOf(o).where((i) => i['service'] != 'fee').fold<int>(0, (s, i) => s + numOf(i['qty']).toInt());
String itemsText(Map<String, dynamic> o) {
  final n = nItems(o);
  return n == 1 ? t('item') : t('items', {'n': '$n'});
}

int stepOf(Map<String, dynamic> o, bool stages) {
  final s = o['status'];
  if (s == 'collected') return 3;
  if (s == 'ready') return 2;
  if (s == 'processing') return 1;
  final due = str(o['dueDate']);
  if (!stages && due.isNotEmpty && due.compareTo(todayStr()) <= 0) return 2;
  return stages ? 0 : 1;
}

// ---------------- widgets ----------------
class Logo extends StatelessWidget {
  final double size;
  final bool full;
  const Logo({super.key, this.size = 40, this.full = false});
  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      padding: EdgeInsets.all(size * .06),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(size * .26)),
      child: ClipRRect(borderRadius: BorderRadius.circular(size * .2), child: Image.asset(full ? co.logo : co.icon, fit: BoxFit.contain)),
    );
  }
}

class Pill extends StatelessWidget {
  final String text;
  final String tone; // wait ready done off
  const Pill(this.text, {super.key, this.tone = 'wait'});
  @override
  Widget build(BuildContext context) {
    final c = {
      'wait': [const Color(0xFFFFF4D6), const Color(0xFF7A5B00)],
      'ready': [const Color(0xFFE3F6E8), const Color(0xFF1C6B33)],
      'done': [const Color(0xFFEEF0F3), const Color(0xFF444444)],
      'off': [const Color(0xFFFDEAEA), const Color(0xFFAA1122)],
    }[tone]!;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: c[0], borderRadius: BorderRadius.circular(99)),
      child: Text(text, style: TextStyle(color: c[1], fontSize: 12, fontWeight: FontWeight.w700)),
    );
  }
}

Widget statusPill(Map<String, dynamic> o, bool stages) {
  if (o['status'] == 'cancelled') return Pill(t('cancelledSt'), tone: 'off');
  final s = stepOf(o, stages);
  if (s == 3) return Pill(t('st_collected'), tone: 'done');
  if (s == 2) return Pill(t('readyPick'), tone: 'ready');
  return Pill('${t('readyBy')} ${fmtD(str(o['dueDate']))}');
}

class Tracker extends StatelessWidget {
  final Map<String, dynamic> order;
  final bool stages;
  final bool big;
  const Tracker(this.order, this.stages, {super.key, this.big = false});
  @override
  Widget build(BuildContext context) {
    if (order['status'] == 'cancelled') return const SizedBox.shrink();
    final s = stepOf(order, stages);
    final at = (order['statusAt'] as Map?) ?? {};
    final steps = [
      ['st_received', Icons.shopping_bag_outlined, at['received'] ?? order['createdAt']],
      ['st_cleaning', Icons.bubble_chart_outlined, at['processing']],
      ['st_ready', Icons.checkroom_outlined, at['ready']],
      ['st_collected', Icons.check_rounded, at['collected']],
    ];
    final dot = big ? 42.0 : 34.0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Stack(children: [
        Positioned(
          left: 0,
          right: 0,
          top: dot / 2 - 2,
          child: LayoutBuilder(builder: (c, b) {
            final w = b.maxWidth * .75;
            return Padding(
              padding: EdgeInsets.symmetric(horizontal: b.maxWidth * .125),
              child: Stack(children: [
                Container(height: 4, width: w, decoration: BoxDecoration(color: const Color(0xFFECEEF2), borderRadius: BorderRadius.circular(4))),
                Container(height: 4, width: w * s / 3, decoration: BoxDecoration(gradient: LinearGradient(colors: [co.accentDk, co.accent]), borderRadius: BorderRadius.circular(4))),
              ]),
            );
          }),
        ),
        Row(
          children: List.generate(4, (n) {
            final done = n < s, now = n == s;
            final when = steps[n][2];
            String sub = '';
            if (big && when != null && n <= s) sub = fmtMs(when, time: true);
            if (big && n == 2 && s < 2 && str(order['dueDate']).isNotEmpty) sub = fmtD(str(order['dueDate']));
            return Expanded(
              child: Column(children: [
                Container(
                  width: dot,
                  height: dot,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: done ? co.accent : Colors.white,
                    border: Border.all(color: done || now ? co.accent : const Color(0xFFE2E4E9), width: 2),
                    boxShadow: now ? [BoxShadow(color: co.accent.withOpacity(.25), spreadRadius: 5)] : null,
                  ),
                  child: Icon(done ? Icons.check_rounded : steps[n][1] as IconData, size: dot * .5, color: done ? co.ink : (now ? co.accentDk : const Color(0xFFB3B6BD))),
                ),
                const SizedBox(height: 6),
                Text(t(steps[n][0] as String), textAlign: TextAlign.center, style: TextStyle(fontSize: big ? 12.5 : 11.5, fontWeight: now ? FontWeight.w800 : FontWeight.w600, color: done || now ? const Color(0xFF15161A) : const Color(0xFF9A9CA3))),
                if (sub.isNotEmpty) Text(sub, textAlign: TextAlign.center, style: const TextStyle(fontSize: 10.5, color: Color(0xFF9A9CA3))),
              ]),
            );
          }),
        ),
      ]),
    );
  }
}

class CardBox extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  const CardBox({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap});
  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFEEF0F3)),
        boxShadow: const [BoxShadow(color: Color(0x0F101828), blurRadius: 18, offset: Offset(0, 4))],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(20),
        child: InkWell(borderRadius: BorderRadius.circular(20), onTap: onTap, child: Padding(padding: padding, child: child)),
      ),
    );
  }
}

class SectionTitle extends StatelessWidget {
  final String text;
  final String? action;
  final VoidCallback? onAction;
  const SectionTitle(this.text, {super.key, this.action, this.onAction});
  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 22, 4, 10),
      child: Row(children: [
        Expanded(child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800))),
        if (action != null) GestureDetector(onTap: onAction, child: Text(action!, style: TextStyle(color: co.nav2, fontWeight: FontWeight.w700))),
      ]),
    );
  }
}

ButtonStyle bigButton() => FilledButton.styleFrom(
      backgroundColor: co.accent,
      foregroundColor: co.ink,
      minimumSize: const Size.fromHeight(52),
      textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    );

ButtonStyle darkButton() => FilledButton.styleFrom(
      backgroundColor: co.nav,
      foregroundColor: Colors.white,
      minimumSize: const Size.fromHeight(48),
      textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    );

ButtonStyle softButton() => FilledButton.styleFrom(
      backgroundColor: const Color(0xFFF1F2F5),
      foregroundColor: const Color(0xFF15161A),
      minimumSize: const Size(0, 44),
      textStyle: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    );

InputDecoration field(String label, {String? hint}) => InputDecoration(
      labelText: label,
      hintText: hint,
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: co.accent, width: 2)),
    );

BoxDecoration heroBox() => BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [co.nav, co.nav2]));
