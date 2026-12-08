import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'config.dart';
import 'i18n.dart';
import 'state.dart';
import 'sheets.dart';
import 'ui.dart';

// ======================= sign in =======================
class SignInScreen extends StatelessWidget {
  final AppState s;
  const SignInScreen(this.s, {super.key});
  @override
  Widget build(BuildContext context) {
    final why = [
      [Icons.notifications_active_outlined, 'why1'],
      [Icons.two_wheeler_rounded, 'why2'],
      [Icons.payments_outlined, 'why3'],
      [Icons.star_rounded, 'why4'],
    ];
    return Scaffold(
      backgroundColor: co.bg,
      body: ListView(padding: EdgeInsets.zero, children: [
        Container(
          decoration: heroBox(),
          padding: EdgeInsets.fromLTRB(20, MediaQuery.of(context).padding.top + 16, 20, 90),
          child: Column(children: [
            _LangSwitch(s, dark: true),
            const SizedBox(height: 22),
            Logo(size: 150, full: true),
            const SizedBox(height: 14),
            Text(co.brand, style: TextStyle(color: co.gold, fontSize: 24, fontWeight: FontWeight.w800)),
            if (co.tagline.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text(co.tagline, style: const TextStyle(color: Colors.white70, fontStyle: FontStyle.italic))),
          ]),
        ),
        Transform.translate(
          offset: const Offset(0, -60),
          child: Container(
            margin: const EdgeInsets.symmetric(horizontal: 14),
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24), boxShadow: const [BoxShadow(color: Color(0x1A101828), blurRadius: 40, offset: Offset(0, 14))]),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(t('signinTitle'), style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Text(t('signinSub'), style: const TextStyle(color: Color(0xFF6B6E76), height: 1.45)),
              const SizedBox(height: 18),
              if (s.status.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text(s.status, style: TextStyle(color: s.status == t('signingIn') ? const Color(0xFF6B6E76) : const Color(0xFFC62828), fontWeight: FontWeight.w600))),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), shape: const StadiumBorder(), side: const BorderSide(color: Color(0xFFDADCE0))),
                onPressed: () => openUrl('${co.base}/c/applogin'),
                icon: const Text('G', style: TextStyle(color: Color(0xFF4285F4), fontWeight: FontWeight.w900, fontSize: 20)),
                label: Text(t('google'), style: const TextStyle(color: Color(0xFF3C4043), fontWeight: FontWeight.w600, fontSize: 15)),
              ),
              const SizedBox(height: 18),
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.45,
                children: why
                    .map((w) => Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(color: const Color(0xFFF6F7F9), borderRadius: BorderRadius.circular(16)),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Container(width: 36, height: 36, decoration: BoxDecoration(color: co.accent.withOpacity(.16), borderRadius: BorderRadius.circular(11)), child: Icon(w[0] as IconData, color: co.accentDk, size: 20)),
                            const SizedBox(height: 8),
                            Text(t(w[1] as String), style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13, height: 1.3)),
                          ]),
                        ))
                    .toList(),
              ),
            ]),
          ),
        ),
        Transform.translate(offset: const Offset(0, -46), child: Text('🔒 ${t('secure')} · ${co.name}', textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF9A9CA3), fontSize: 12.5))),
      ]),
    );
  }
}

class _LangSwitch extends StatelessWidget {
  final AppState s;
  final bool dark;
  const _LangSwitch(this.s, {this.dark = false});
  @override
  Widget build(BuildContext context) {
    Widget b(String l, String label) {
      final on = lang == l;
      return GestureDetector(
        onTap: () => s.setLang(l),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          decoration: BoxDecoration(color: on ? (dark ? Colors.white : co.nav) : Colors.transparent, borderRadius: BorderRadius.circular(99)),
          child: Text(label, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: on ? (dark ? const Color(0xFF15161A) : Colors.white) : (dark ? Colors.white : const Color(0xFF555555)))),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(color: dark ? Colors.white24 : const Color(0xFFF1F2F5), borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [b('en', 'English'), b('sw', 'Kiswahili')]),
    );
  }
}

// ======================= link your orders =======================
class LinkScreen extends StatefulWidget {
  final AppState s;
  const LinkScreen(this.s, {super.key});
  @override
  State<LinkScreen> createState() => _LinkScreenState();
}

class _LinkScreenState extends State<LinkScreen> {
  final ticket = TextEditingController();
  final phone = TextEditingController();
  bool busy = false;
  String err = '';
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: co.bg,
      appBar: _bar(widget.s),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        const SizedBox(height: 8),
        Icon(Icons.receipt_long_rounded, size: 64, color: co.accent),
        const SizedBox(height: 12),
        Text(t('linkTitle'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        Text(t('linkSub'), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF6B6E76), height: 1.4)),
        const SizedBox(height: 20),
        TextField(controller: ticket, textCapitalization: TextCapitalization.characters, decoration: field(t('ticket'), hint: '${co.short}0427')),
        const SizedBox(height: 12),
        TextField(controller: phone, keyboardType: TextInputType.phone, decoration: field(t('phoneGiven'), hint: '07XX XXX XXX')),
        if (err.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(err, style: const TextStyle(color: Color(0xFFC62828), fontWeight: FontWeight.w600))),
        const SizedBox(height: 16),
        FilledButton(
          style: bigButton(),
          onPressed: busy
              ? null
              : () async {
                  if (ticket.text.trim().isEmpty || phone.text.trim().isEmpty) {
                    setState(() => err = t('saveFirst'));
                    return;
                  }
                  setState(() {
                    busy = true;
                    err = '';
                  });
                  final e = await widget.s.link(ticket.text.trim(), phone.text.trim());
                  if (!mounted) return;
                  setState(() {
                    busy = false;
                    err = e ?? '';
                  });
                },
          child: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(t('linkBtn')),
        ),
        const SizedBox(height: 14),
        Text(t('linkHint'), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF868991), fontSize: 13)),
        const SizedBox(height: 20),
        Center(child: _LangSwitch(widget.s)),
        const SizedBox(height: 10),
        TextButton(onPressed: widget.s.signOut, child: Text(t('signOut'))),
      ]),
    );
  }
}

PreferredSizeWidget _bar(AppState s) => AppBar(
      backgroundColor: co.nav,
      foregroundColor: Colors.white,
      titleSpacing: 12,
      title: Row(children: [
        const Logo(size: 38),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(co.brand, style: TextStyle(color: co.gold, fontWeight: FontWeight.w800, fontSize: 16)),
            Text(co.name.substring(co.brand.length).trim(), style: const TextStyle(color: Colors.white70, fontSize: 12)),
          ]),
        ),
      ]),
      bottom: s.syncing
          ? PreferredSize(preferredSize: const Size.fromHeight(3), child: LinearProgressIndicator(minHeight: 3, color: co.accent, backgroundColor: Colors.transparent))
          : null,
    );

// ======================= main app with tabs =======================
class Shell extends StatefulWidget {
  final AppState s;
  const Shell(this.s, {super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  int tab = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState st) {
    if (st == AppLifecycleState.resumed) widget.s.refresh();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    final pages = [HomeTab(s, go: (i) => setState(() => tab = i)), OrdersTab(s), PricesTab(s), MeTab(s)];
    final active = s.orders.where(isActive).length;
    return Scaffold(
      backgroundColor: co.bg,
      appBar: _bar(s),
      body: RefreshIndicator(color: co.accent, onRefresh: s.refresh, child: pages[tab]),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerDocked,
      floatingActionButton: FloatingActionButton.large(
        backgroundColor: co.accent,
        foregroundColor: co.ink,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
        onPressed: () => bookSheet(context, s),
        child: Column(mainAxisSize: MainAxisSize.min, children: [const Icon(Icons.two_wheeler_rounded, size: 30), Text(t('book'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800))]),
      ),
      bottomNavigationBar: BottomAppBar(
        color: Colors.white,
        height: 68,
        padding: EdgeInsets.zero,
        shape: const CircularNotchedRectangle(),
        notchMargin: 6,
        child: Row(children: [
          _navItem(0, Icons.home_rounded, t('home')),
          _navItem(1, Icons.receipt_long_rounded, t('orders'), badge: active),
          const SizedBox(width: 92),
          _navItem(2, Icons.sell_outlined, t('prices')),
          _navItem(3, Icons.person_rounded, t('me')),
        ]),
      ),
    );
  }

  Widget _navItem(int i, IconData icon, String label, {int badge = 0}) {
    final on = tab == i;
    return Expanded(
      child: InkWell(
        onTap: () => setState(() => tab = i),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Badge(isLabelVisible: badge > 0, label: Text('$badge'), child: Icon(icon, color: on ? co.accentDk : const Color(0xFF8A8D95))),
          const SizedBox(height: 3),
          Text(label, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: on ? co.nav : const Color(0xFF8A8D95))),
        ]),
      ),
    );
  }
}

// ======================= HOME =======================
class HomeTab extends StatelessWidget {
  final AppState s;
  final void Function(int) go;
  const HomeTab(this.s, {super.key, required this.go});
  @override
  Widget build(BuildContext context) {
    final cust = s.customer ?? {};
    final shop = (s.me?['shop'] as Map?) ?? {};
    final stages = shop['stages'] == true;
    final active = s.orders.where(isActive).toList();
    final owe = active.fold<num>(0, (a, o) => a + numOf(o['bal']));
    final firstOwe = active.where((o) => numOf(o['bal']) > 0).toList();
    final name = str(cust['name']).isNotEmpty ? str(cust['name']) : str((s.me?['account'] as Map?)?['name']);
    final first = name.split(' ').first;
    final hour = DateTime.now().toUtc().add(const Duration(hours: 3)).hour;
    final greet = hour < 12 ? t('goodMorning') : hour < 17 ? t('goodAfternoon') : t('goodEvening');
    final pts = cust['points'];
    final loyalty = s.me?['loyalty'] as Map?;
    final phone = str(shop['phone']).replaceAll(RegExp(r'[^\d+]'), '');
    final wa = phone.replaceFirst(RegExp(r'^\+'), '').replaceFirst(RegExp(r'^0'), '255');

    Widget stat(String big, String small, VoidCallback? tap) => Expanded(
          child: GestureDetector(
            onTap: tap,
            child: Container(
              margin: const EdgeInsets.symmetric(horizontal: 4),
              padding: const EdgeInsets.all(11),
              decoration: BoxDecoration(color: Colors.white.withOpacity(.1), borderRadius: BorderRadius.circular(16), border: Border.all(color: Colors.white24)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                FittedBox(fit: BoxFit.scaleDown, child: Text(big, style: TextStyle(color: co.gold, fontSize: 18, fontWeight: FontWeight.w800))),
                Text(small, style: const TextStyle(color: Colors.white70, fontSize: 12)),
              ]),
            ),
          ),
        );

    Widget quick(IconData i, String label, Color bg, Color fg, VoidCallback tap) => Expanded(
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: tap,
            child: Column(children: [
              Container(width: 52, height: 52, decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(16)), child: Icon(i, color: fg)),
              const SizedBox(height: 7),
              Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
            ]),
          ),
        );

    return ListView(padding: EdgeInsets.zero, children: [
      Container(
        decoration: heroBox(),
        padding: const EdgeInsets.fromLTRB(14, 16, 14, 60),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.symmetric(horizontal: 4), child: Text('$greet,', style: const TextStyle(color: Colors.white70, fontSize: 15))),
          Padding(padding: const EdgeInsets.fromLTRB(4, 0, 4, 14), child: Text('$first 👋', style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800))),
          Row(children: [
            stat('${active.length}', t('inShop'), () => go(1)),
            stat(owe > 0 ? plain(owe) : '✓', owe > 0 ? t('toPay') : t('nothingToPay'), firstOwe.isNotEmpty ? () => paySheet(context, s, firstOwe.first) : null),
            if (pts != null) stat('$pts', t('points'), () => go(3)),
          ]),
        ]),
      ),
      Transform.translate(
        offset: const Offset(0, -42),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Container(
              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22), boxShadow: const [BoxShadow(color: Color(0x14101828), blurRadius: 30, offset: Offset(0, 8))]),
              child: Row(children: [
                quick(Icons.two_wheeler_rounded, t('bookPickup'), co.accent.withOpacity(.16), co.accentDk, () => bookSheet(context, s)),
                quick(Icons.payments_outlined, t('pay'), const Color(0xFFE8F5EC), const Color(0xFF1C7C3A), () => firstOwe.isNotEmpty ? paySheet(context, s, firstOwe.first) : go(1)),
                quick(Icons.sell_outlined, t('priceList'), co.nav.withOpacity(.08), co.nav, () => go(2)),
                quick(Icons.chat_rounded, t('whatsapp'), const Color(0xFFE7F8EE), const Color(0xFF128C4A), () => phone.isNotEmpty ? openUrl('https://wa.me/$wa') : go(3)),
              ]),
            ),
            SectionTitle(t('yourClothes'), action: active.isNotEmpty ? t('seeAll') : null, onAction: () => go(1)),
            if (active.isEmpty) _empty(context, s) else ...active.take(3).map((o) => OrderCard(s, o, stages)),
            ..._pickups(context, s),
            ..._offers(context, s),
            if (loyalty != null && pts != null) LoyaltyCard(loyalty, numOf(pts).toInt(), str(cust['name'])),
            const SizedBox(height: 12),
            ShopCard(s),
            const SizedBox(height: 40),
          ]),
        ),
      ),
    ]);
  }
}

Widget _empty(BuildContext context, AppState s) => CardBox(
      padding: const EdgeInsets.all(24),
      child: Column(children: [
        Container(width: 76, height: 76, decoration: BoxDecoration(color: co.accent.withOpacity(.15), borderRadius: BorderRadius.circular(24)), child: Icon(Icons.checkroom_rounded, size: 40, color: co.accentDk)),
        const SizedBox(height: 12),
        Text(t('noClothes'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800), textAlign: TextAlign.center),
        const SizedBox(height: 4),
        Text(t('noClothesSub'), style: const TextStyle(color: Color(0xFF6B6E76)), textAlign: TextAlign.center),
        const SizedBox(height: 14),
        FilledButton.icon(style: bigButton(), onPressed: () => bookSheet(context, s), icon: const Icon(Icons.two_wheeler_rounded), label: Text(t('bookPickup'))),
      ]),
    );

List<Widget> _pickups(BuildContext context, AppState s) {
  final l = ((s.me?['pickups'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
  if (l.isEmpty) return [];
  return [
    SectionTitle(t('requests')),
    CardBox(
      padding: EdgeInsets.zero,
      child: Column(
        children: l.map((d) {
          final pickup = d['type'] == 'pickup';
          final done = d['status'] == 'done';
          final addr = str(d['address']).replaceAll(RegExp(r' \(map: .*\)$'), '');
          return ListTile(
            leading: Container(width: 40, height: 40, decoration: BoxDecoration(color: pickup ? co.accent.withOpacity(.16) : const Color(0xFFE8F5EC), borderRadius: BorderRadius.circular(13)), child: Icon(pickup ? Icons.two_wheeler_rounded : Icons.card_giftcard_rounded, color: pickup ? co.accentDk : const Color(0xFF1C7C3A))),
            title: Text('${pickup ? t('pickupT') : t('deliveryT')}${str(d['ticket']).isNotEmpty ? ' · ${str(d['ticket'])}' : ''}', style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${fmtD(str(d['date']))}${str(d['time']).isNotEmpty ? ' · ${str(d['time'])}' : ''} · $addr', maxLines: 1, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 4),
              Pill(done ? t('done') : d['confirmed'] == true ? t('confirmed') : t('waiting'), tone: done ? 'done' : d['confirmed'] == true ? 'ready' : 'wait'),
            ]),
            trailing: done
                ? null
                : IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () async {
                      final ok = await showDialog<bool>(
                        context: context,
                        builder: (c) => AlertDialog(content: Text(t('cancelQ')), actions: [
                          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(t('no'))),
                          FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(t('yes'))),
                        ]),
                      );
                      if (ok != true) return;
                      final err = await s.action('/api/c/pickup/cancel', {'id': str(d['id'])});
                      if (context.mounted) toast(context, err ?? t('cancelled'));
                    },
                  ),
          );
        }).toList(),
      ),
    ),
  ];
}

List<Widget> _offers(BuildContext context, AppState s) {
  final l = ((s.me?['offers'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
  if (l.isEmpty) return [];
  final grads = [
    [co.nav, co.nav2],
    [co.accentDk, co.accent],
    [const Color(0xFF1F7A45), const Color(0xFF2FA865)],
  ];
  return [
    SectionTitle(t('offers')),
    SizedBox(
      height: 190,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: l.length,
        separatorBuilder: (_, __) => const SizedBox(width: 12),
        itemBuilder: (c, i) {
          final x = l[i];
          final g = grads[i % 3];
          final fg = i % 3 == 1 ? co.ink : Colors.white;
          return Container(
            width: 260,
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(22), gradient: LinearGradient(colors: g)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Text(x['type'] == 'amt' ? money(x['value']) : '${str(x['value'])}%', style: TextStyle(color: fg, fontSize: 32, fontWeight: FontWeight.w800)),
                const SizedBox(width: 6),
                Padding(padding: const EdgeInsets.only(bottom: 5), child: Text(t('off'), style: TextStyle(color: fg.withOpacity(.85)))),
              ]),
              const SizedBox(height: 8),
              Text(str(x['description']), maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: fg)),
              const Spacer(),
              GestureDetector(
                onTap: () {
                  Clipboard.setData(ClipboardData(text: str(x['code'])));
                  toast(context, '${t('copied')}: ${str(x['code'])}');
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                  decoration: BoxDecoration(border: Border.all(color: fg, width: 2), borderRadius: BorderRadius.circular(10), color: Colors.white.withOpacity(.15)),
                  child: Text(str(x['code']), style: TextStyle(color: fg, fontWeight: FontWeight.w800, letterSpacing: 1.2)),
                ),
              ),
              const SizedBox(height: 6),
              Text('${t('useCode')}${str(x['expires']).isNotEmpty ? ' · ${fmtD(str(x['expires']))}' : ''}', style: TextStyle(color: fg.withOpacity(.8), fontSize: 11.5)),
            ]),
          );
        },
      ),
    ),
  ];
}

class OrderCard extends StatelessWidget {
  final AppState s;
  final Map<String, dynamic> o;
  final bool stages;
  const OrderCard(this.s, this.o, this.stages, {super.key});
  @override
  Widget build(BuildContext context) {
    final bal = numOf(o['bal']);
    return CardBox(
      onTap: () => orderSheet(context, s, o),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(str(o['ticket']), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: .4)),
              Text('${itemsText(o)}${o['express'] == true ? ' · ⚡ ${t('express')}' : ''}${str(o['branch']).isNotEmpty ? ' · ${str(o['branch'])}' : ''}', style: const TextStyle(color: Color(0xFF868991), fontSize: 13)),
            ]),
          ),
          statusPill(o, stages),
        ]),
        Tracker(o, stages),
        Row(children: [
          Expanded(child: Text('${t('total')} ${money(o['total'])}', style: const TextStyle(fontWeight: FontWeight.w600))),
          if (o['onAccount'] == true)
            Text(t('onAccount'))
          else if (bal > 0)
            Text('${t('balance')} ${money(bal)}', style: const TextStyle(color: Color(0xFFC2410C), fontWeight: FontWeight.w800))
          else
            Text(t('paidOk'), style: const TextStyle(color: Color(0xFF1C7C3A), fontWeight: FontWeight.w800)),
        ]),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: FilledButton.icon(style: softButton(), onPressed: () => orderSheet(context, s, o), icon: const Icon(Icons.receipt_rounded, size: 18), label: Text(t('receipt')))),
          if (bal > 0) ...[
            const SizedBox(width: 8),
            Expanded(child: FilledButton.icon(style: softButton().copyWith(backgroundColor: WidgetStatePropertyAll(co.accent), foregroundColor: WidgetStatePropertyAll(co.ink)), onPressed: () => paySheet(context, s, o), icon: const Icon(Icons.payments_outlined, size: 18), label: Text('${t('pay')} ${plain(bal)}'))),
          ] else if (stepOf(o, stages) == 2) ...[
            const SizedBox(width: 8),
            Expanded(child: FilledButton.icon(style: softButton().copyWith(backgroundColor: WidgetStatePropertyAll(co.accent), foregroundColor: WidgetStatePropertyAll(co.ink)), onPressed: () => bookSheet(context, s, type: 'delivery', orderId: str(o['id'])), icon: const Icon(Icons.card_giftcard_rounded, size: 18), label: Text(t('deliverMe')))),
          ],
        ]),
      ]),
    );
  }
}

class LoyaltyCard extends StatelessWidget {
  final Map loyalty;
  final int pts;
  final String name;
  const LoyaltyCard(this.loyalty, this.pts, this.name, {super.key});
  @override
  Widget build(BuildContext context) {
    final minR = numOf(loyalty['minRedeem']).toInt();
    final need = (minR - pts) > 0 ? minR - pts : 0;
    final pct = minR > 0 ? (pts / minR).clamp(0.0, 1.0) : 1.0;
    return Container(
      margin: const EdgeInsets.only(top: 22),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(24), gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [co.nav, co.nav2]), boxShadow: [BoxShadow(color: co.nav.withOpacity(.35), blurRadius: 30, offset: const Offset(0, 12))]),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(Icons.star_rounded, color: co.gold, size: 20),
          const SizedBox(width: 6),
          Expanded(child: Text(t('loyalTitle'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700))),
          const Logo(size: 36),
        ]),
        const SizedBox(height: 12),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text('$pts', style: TextStyle(color: co.gold, fontSize: 42, fontWeight: FontWeight.w800)),
          const SizedBox(width: 6),
          Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(t('points'), style: const TextStyle(color: Colors.white))),
        ]),
        Text('${t('worth')} ${money(pts * numOf(loyalty['pointValue']))}', style: const TextStyle(color: Colors.white70, fontSize: 13)),
        const SizedBox(height: 10),
        ClipRRect(borderRadius: BorderRadius.circular(8), child: LinearProgressIndicator(value: pct.toDouble(), minHeight: 8, color: co.gold, backgroundColor: Colors.white24)),
        const SizedBox(height: 10),
        Text(need > 0 ? t('moreToUse', {'n': '$need'}) : t('canUse'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
        const SizedBox(height: 4),
        Text('${t('earn', {'m': money(loyalty['spendPerPoint'])})} · $name', style: const TextStyle(color: Colors.white60, fontSize: 12)),
      ]),
    );
  }
}

class ShopCard extends StatelessWidget {
  final AppState s;
  const ShopCard(this.s, {super.key});
  @override
  Widget build(BuildContext context) {
    final shop = (s.me?['shop'] as Map?) ?? {};
    final phone = str(shop['phone']).replaceAll(RegExp(r'[^\d+]'), '');
    final wa = phone.replaceFirst(RegExp(r'^\+'), '').replaceFirst(RegExp(r'^0'), '255');
    return CardBox(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          const Logo(size: 46),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(str(shop['name']).isNotEmpty ? str(shop['name']) : co.name, style: const TextStyle(fontWeight: FontWeight.w800)),
              Text('📍 ${str(shop['address']).isNotEmpty ? str(shop['address']) : 'Dodoma, Tanzania'}', style: const TextStyle(color: Color(0xFF868991), fontSize: 13)),
              if (str(shop['hours']).isNotEmpty) Text('🕘 ${str(shop['hours'])}', style: const TextStyle(color: Color(0xFF868991), fontSize: 13)),
            ]),
          ),
        ]),
        if (phone.isNotEmpty) ...[
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: FilledButton.icon(style: softButton(), onPressed: () => openUrl('tel:$phone'), icon: const Icon(Icons.call_rounded, size: 18), label: Text(t('call')))),
            const SizedBox(width: 8),
            Expanded(child: FilledButton.icon(style: softButton(), onPressed: () => openUrl('https://wa.me/$wa'), icon: const Icon(Icons.chat_rounded, size: 18), label: Text(t('whatsapp')))),
          ]),
        ],
      ]),
    );
  }
}

// ======================= ORDERS =======================
class OrdersTab extends StatefulWidget {
  final AppState s;
  const OrdersTab(this.s, {super.key});
  @override
  State<OrdersTab> createState() => _OrdersTabState();
}

class _OrdersTabState extends State<OrdersTab> {
  String show = 'active';
  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    final stages = (s.me?['shop'] as Map?)?['stages'] == true;
    final active = s.orders.where(isActive).toList();
    final past = s.orders.where((o) => !isActive(o)).toList();
    return ListView(padding: const EdgeInsets.all(14), children: [
      Text(t('orders'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
      const SizedBox(height: 10),
      SegmentedButton<String>(
        segments: [
          ButtonSegment(value: 'active', label: Text('${t('active')} (${active.length})')),
          ButtonSegment(value: 'past', label: Text('${t('history')} (${past.length})')),
        ],
        selected: {show},
        onSelectionChanged: (v) => setState(() => show = v.first),
      ),
      const SizedBox(height: 14),
      if (show == 'active') ...(active.isEmpty ? [_empty(context, s)] : active.map((o) => OrderCard(s, o, stages))),
      if (show == 'past')
        if (past.isEmpty)
          Padding(padding: const EdgeInsets.all(30), child: Text(t('noHistory'), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF868991))))
        else
          CardBox(
            padding: EdgeInsets.zero,
            child: Column(
              children: past.take(60).map((o) {
                final rating = o['rating'] as Map?;
                return ListTile(
                  onTap: () => orderSheet(context, s, o),
                  leading: Container(width: 38, height: 38, decoration: BoxDecoration(color: const Color(0xFFF1F2F5), borderRadius: BorderRadius.circular(12)), child: Icon(o['status'] == 'cancelled' ? Icons.close_rounded : Icons.check_rounded, color: const Color(0xFF6B6E76))),
                  title: Text(str(o['ticket']), style: const TextStyle(fontWeight: FontWeight.w800)),
                  subtitle: Text('${fmtMs(o['createdAt'])} · ${itemsText(o)} · ${money(o['total'])}'),
                  trailing: o['status'] == 'collected' && rating == null
                      ? TextButton.icon(onPressed: () => rateSheet(context, s, o), icon: const Icon(Icons.star_rounded, color: Color(0xFFF5A524)), label: Text(t('rate')))
                      : rating != null
                          ? Text('★' * numOf(rating['stars']).toInt(), style: const TextStyle(color: Color(0xFFF5A524)))
                          : statusPill(o, stages),
                );
              }).toList(),
            ),
          ),
      const SizedBox(height: 60),
    ]);
  }
}

// ======================= PRICES =======================
class PricesTab extends StatefulWidget {
  final AppState s;
  const PricesTab(this.s, {super.key});
  @override
  State<PricesTab> createState() => _PricesTabState();
}

class _PricesTabState extends State<PricesTab> {
  String q = '', cat = '';
  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    final shop = (s.me?['shop'] as Map?) ?? {};
    final list = ((s.me?['prices'] as List?) ?? []).map((e) => (e as Map).cast<String, dynamic>()).toList();
    final cats = <String>{for (final x in list) str(x['cat'])}.toList();
    final ql = q.trim().toLowerCase();
    final shown = list.where((x) => (cat.isEmpty || str(x['cat']) == cat) && (ql.isEmpty || str(x['name']).toLowerCase().contains(ql) || str(x['cat']).toLowerCase().contains(ql))).toList();
    return ListView(padding: const EdgeInsets.all(14), children: [
      Text(t('prices'), style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
      const SizedBox(height: 4),
      Text(t('expressNote', {'d': str(shop['turnaround'] ?? 3), 'p': str(shop['expressPct'] ?? 50)}), style: const TextStyle(color: Color(0xFF6B6E76))),
      const SizedBox(height: 12),
      TextField(onChanged: (v) => setState(() => q = v), decoration: field(t('search')).copyWith(prefixIcon: const Icon(Icons.search_rounded))),
      const SizedBox(height: 10),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(label: Text(t('all')), selected: cat.isEmpty, onSelected: (_) => setState(() => cat = ''))),
          ...cats.map((c) => Padding(padding: const EdgeInsets.only(right: 8), child: ChoiceChip(label: Text(c), selected: cat == c, onSelected: (_) => setState(() => cat = c)))),
        ]),
      ),
      const SizedBox(height: 12),
      if (list.isEmpty)
        Padding(padding: const EdgeInsets.all(30), child: Text(t('noPrices'), textAlign: TextAlign.center))
      else
        CardBox(
          padding: EdgeInsets.zero,
          child: Column(
            children: shown.map((x) {
              final p = (x['prices'] as Map?) ?? {};
              return Container(
                width: double.infinity,
                padding: const EdgeInsets.all(14),
                decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFF1F2F5)))),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(str(x['name']), style: const TextStyle(fontWeight: FontWeight.w800)),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final k in ['dry', 'wash', 'iron'])
                      if (numOf(p[k]) > 0)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(color: const Color(0xFFF6F7F9), borderRadius: BorderRadius.circular(12)),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(t(k), style: const TextStyle(fontSize: 11, color: Color(0xFF868991), fontWeight: FontWeight.w600)),
                            Text(money(p[k]), style: const TextStyle(fontWeight: FontWeight.w800)),
                          ]),
                        ),
                  ]),
                ]),
              );
            }).toList(),
          ),
        ),
      ..._offers(context, s),
      const SizedBox(height: 60),
    ]);
  }
}

// ======================= ME =======================
class MeTab extends StatefulWidget {
  final AppState s;
  const MeTab(this.s, {super.key});
  @override
  State<MeTab> createState() => _MeTabState();
}

class _MeTabState extends State<MeTab> {
  late final TextEditingController name, addr;
  String bday = '';
  bool busy = false;
  @override
  void initState() {
    super.initState();
    final pr = (widget.s.me?['profile'] as Map?) ?? {};
    name = TextEditingController(text: str(pr['name']).isNotEmpty ? str(pr['name']) : str(widget.s.customer?['name']));
    addr = TextEditingController(text: str(pr['address']));
    bday = RegExp(r'^\d{4}-').hasMatch(str(pr['birthday'])) ? str(pr['birthday']) : '';
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    final a = (s.me?['account'] as Map?) ?? {};
    final cust = s.customer ?? {};
    final loyalty = s.me?['loyalty'] as Map?;
    final pic = str(a['picture']);
    return ListView(padding: EdgeInsets.zero, children: [
      Container(
        decoration: heroBox(),
        padding: const EdgeInsets.fromLTRB(16, 22, 16, 56),
        child: Column(children: [
          CircleAvatar(
            radius: 40,
            backgroundColor: co.accent,
            backgroundImage: pic.isNotEmpty ? NetworkImage(pic) : null,
            child: pic.isEmpty ? Text(str(cust['name']).isNotEmpty ? str(cust['name'])[0] : '?', style: TextStyle(fontSize: 32, color: co.ink, fontWeight: FontWeight.w800)) : null,
          ),
          const SizedBox(height: 10),
          Text(str(cust['name']), style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
          Text(str(a['email']), style: const TextStyle(color: Colors.white70)),
          Text('${t('linkedTo')} ${str(cust['phone'])}', style: const TextStyle(color: Colors.white60, fontSize: 13)),
        ]),
      ),
      Transform.translate(
        offset: const Offset(0, -40),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (loyalty != null && cust['points'] != null) Transform.translate(offset: const Offset(0, -22), child: LoyaltyCard(loyalty, numOf(cust['points']).toInt(), str(cust['name']))),
            CardBox(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('👤 ${t('profile')}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                const SizedBox(height: 12),
                TextField(controller: name, decoration: field(t('name'))),
                const SizedBox(height: 10),
                TextField(controller: addr, decoration: field(t('address'), hint: t('addressPh'))),
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50), alignment: Alignment.centerLeft, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14))),
                  onPressed: () async {
                    final init = DateTime.tryParse(bday.isNotEmpty ? '${bday}T12:00:00' : '') ?? DateTime(1995, 1, 1);
                    final p = await showDatePicker(context: context, firstDate: DateTime(1920), lastDate: DateTime.now(), initialDate: init);
                    if (p != null) setState(() => bday = '${p.year.toString().padLeft(4, '0')}-${p.month.toString().padLeft(2, '0')}-${p.day.toString().padLeft(2, '0')}');
                  },
                  icon: const Icon(Icons.cake_outlined),
                  label: Text('${t('bday')}: ${bday.isNotEmpty ? fmtD(bday) : '—'}'),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  style: darkButton(),
                  onPressed: busy
                      ? null
                      : () async {
                          setState(() => busy = true);
                          final err = await s.action('/api/c/profile', {'name': name.text, 'address': addr.text, 'birthday': bday});
                          if (!mounted) return;
                          setState(() => busy = false);
                          toast(context, err ?? t('saved'));
                        },
                  child: Text(t('save')),
                ),
              ]),
            ),
            CardBox(
              child: Row(children: [
                Expanded(child: Text('🌐 ${t('language')}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                _LangSwitch(s),
              ]),
            ),
            ShopCard(s),
            const SizedBox(height: 6),
            FilledButton.icon(
              style: softButton(),
              onPressed: () async {
                await s.signOut();
              },
              icon: const Icon(Icons.logout_rounded),
              label: Text(t('signOut')),
            ),
            const SizedBox(height: 14),
            Text(co.name, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF9A9CA3), fontSize: 12.5)),
            const SizedBox(height: 40),
          ]),
        ),
      ),
    ]);
  }
}
