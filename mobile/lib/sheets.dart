import 'dart:async';
import 'package:flutter/material.dart';
import 'config.dart';
import 'i18n.dart';
import 'state.dart';
import 'ui.dart';
import 'api.dart';

Future<T?> showSheet<T>(BuildContext context, Widget Function(BuildContext) builder) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
    builder: (c) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(c).viewInsets.bottom),
      child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(18, 0, 18, 24), child: builder(c)),
    ),
  );
}

Widget _head(BuildContext c, String title, {Widget? sub}) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)), if (sub != null) Padding(padding: const EdgeInsets.only(top: 6), child: sub)])),
        IconButton.filledTonal(onPressed: () => Navigator.pop(c), icon: const Icon(Icons.close_rounded)),
      ]),
    );

// ---------------- one order ----------------
void orderSheet(BuildContext context, AppState s, Map<String, dynamic> o) {
  final stages = (s.me?['shop'] as Map?)?['stages'] == true;
  final sv = {'dry': t('dry'), 'wash': t('wash'), 'iron': t('iron'), 'fee': t('fee')};
  showSheet(context, (c) {
    final pub = str(o['pub']);
    final pays = ((o['payments'] as List?) ?? []).cast<Map>();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      _head(c, str(o['ticket']), sub: Align(alignment: Alignment.centerLeft, child: statusPill(o, stages))),
      Tracker(o, stages, big: true),
      if (pub.isNotEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: ClipRRect(borderRadius: BorderRadius.circular(16), child: Image.network('${co.base}/r/$pub.jpg', errorBuilder: (_, __, ___) => const SizedBox.shrink())),
        ),
      ...itemsOf(o).map((i) => Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(children: [
              Expanded(child: Text(i['service'] == 'fee' ? str(i['garment']) : '${str(i['qty'])} × ${str(i['garment'])}  ·  ${sv[i['service']] ?? ''}')),
              Text(money(numOf(i['qty']) * numOf(i['price']))),
            ]),
          )),
      const Divider(height: 20),
      _row(t('total'), money(o['total'])),
      _row(t('paid'), money(o['paid'])),
      _row(t('balance'), o['onAccount'] == true ? t('onAccount') : money(o['bal']), bold: true),
      ...pays.map((p) => Text('✓ ${money(p['amount'])} · ${str(p['method'])} · ${fmtMs(p['at'])}', style: const TextStyle(color: Color(0xFF868991), fontSize: 13))),
      const SizedBox(height: 14),
      if (numOf(o['bal']) > 0)
        FilledButton.icon(
          style: bigButton(),
          onPressed: () {
            Navigator.pop(c);
            paySheet(context, s, o);
          },
          icon: const Icon(Icons.payments_outlined),
          label: Text('${t('pay')} ${money(o['bal'])}'),
        ),
      if (isActive(o)) ...[
        const SizedBox(height: 8),
        FilledButton.icon(
          style: darkButton(),
          onPressed: () {
            Navigator.pop(c);
            bookSheet(context, s, type: 'delivery', orderId: str(o['id']));
          },
          icon: const Icon(Icons.card_giftcard_rounded),
          label: Text(t('deliverMe')),
        ),
      ],
      if (o['status'] == 'collected' && o['rating'] == null) ...[
        const SizedBox(height: 8),
        FilledButton.icon(
          style: darkButton(),
          onPressed: () {
            Navigator.pop(c);
            rateSheet(context, s, o);
          },
          icon: const Icon(Icons.star_rounded),
          label: Text(t('rate')),
        ),
      ],
    ]);
  });
}

Widget _row(String a, String b, {bool bold = false}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(children: [
        Expanded(child: Text(a, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, fontSize: bold ? 17 : 15))),
        Text(b, style: TextStyle(fontWeight: bold ? FontWeight.w800 : FontWeight.w500, fontSize: bold ? 17 : 15)),
      ]),
    );

// ---------------- book pickup / delivery ----------------
void bookSheet(BuildContext context, AppState s, {String type = 'pickup', String orderId = ''}) {
  final active = s.orders.where(isActive).toList();
  var ty = type;
  var day = todayStr();
  var slot = '09:00';
  var oid = orderId.isNotEmpty ? orderId : (active.length == 1 ? str(active.first['id']) : '');
  final addr = TextEditingController(text: str((s.me?['profile'] as Map?)?['address']));
  final notes = TextEditingController();
  var busy = false;
  final stages = (s.me?['shop'] as Map?)?['stages'] == true;
  showSheet(context, (c) => StatefulBuilder(builder: (c, set) {
        final days = [
          [todayStr(), t('today')],
          [addDays(todayStr(), 1), t('tomorrow')],
          [addDays(todayStr(), 2), fmtD(addDays(todayStr(), 2))],
        ];
        final slots = [
          ['09:00', 'morning', '8–12'],
          ['14:00', 'afternoon', '12–4'],
          ['17:00', 'evening', '4–7'],
          ['', 'anyTime', ''],
        ];
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _head(c, ty == 'pickup' ? t('pickupT') : t('deliveryT')),
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'pickup', label: Text(t('pickupT')), icon: const Icon(Icons.two_wheeler_rounded)),
              ButtonSegment(value: 'delivery', label: Text(t('deliveryT')), icon: const Icon(Icons.card_giftcard_rounded)),
            ],
            selected: {ty},
            onSelectionChanged: (v) => set(() => ty = v.first),
          ),
          if (ty == 'delivery' && active.isNotEmpty) ...[
            const SizedBox(height: 14),
            DropdownButtonFormField<String>(
              value: active.any((o) => str(o['id']) == oid) ? oid : null,
              decoration: field(t('whichOrder')),
              items: active.map((o) => DropdownMenuItem(value: str(o['id']), child: Text('${str(o['ticket'])} · ${itemsText(o)}${stepOf(o, stages) == 2 ? ' · ${t('st_ready')}' : ''}'))).toList(),
              onChanged: (v) => set(() => oid = v ?? ''),
            ),
          ],
          const SizedBox(height: 14),
          Text(t('day'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Wrap(spacing: 8, runSpacing: 8, children: [
            ...days.map((d) => ChoiceChip(label: Text(d[1]), selected: day == d[0], onSelected: (_) => set(() => day = d[0]))),
            ActionChip(
              avatar: const Icon(Icons.calendar_month_rounded, size: 18),
              label: Text(days.any((d) => d[0] == day) ? t('otherDay') : fmtD(day)),
              onPressed: () async {
                final now = DateTime.parse('${todayStr()}T12:00:00');
                final p = await showDatePicker(context: c, firstDate: now, lastDate: now.add(const Duration(days: 60)), initialDate: DateTime.parse('${day}T12:00:00'));
                if (p != null) set(() => day = '${p.year.toString().padLeft(4, '0')}-${p.month.toString().padLeft(2, '0')}-${p.day.toString().padLeft(2, '0')}');
              },
            ),
          ]),
          const SizedBox(height: 14),
          Text(t('time'), style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Row(
              children: slots
                  .map((x) => Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 3),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(12),
                            onTap: () => set(() => slot = x[0]),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 10),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(12),
                                color: slot == x[0] ? co.accent.withOpacity(.14) : Colors.white,
                                border: Border.all(color: slot == x[0] ? co.accent : const Color(0xFFE2E4E9)),
                              ),
                              child: Column(children: [
                                Text(t(x[1]), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5), textAlign: TextAlign.center),
                                if (x[2].isNotEmpty) Text(x[2], style: const TextStyle(fontSize: 11, color: Color(0xFF868991))),
                              ]),
                            ),
                          ),
                        ),
                      ))
                  .toList()),
          const SizedBox(height: 14),
          TextField(controller: addr, maxLines: 2, decoration: field(t('address'), hint: t('addressPh'))),
          const SizedBox(height: 12),
          TextField(controller: notes, decoration: field(t('notes'), hint: t('notesPh'))),
          const SizedBox(height: 16),
          FilledButton(
            style: bigButton(),
            onPressed: busy
                ? null
                : () async {
                    set(() => busy = true);
                    final err = await s.action('/api/c/pickup', {
                      'type': ty,
                      'date': day,
                      'time': slot,
                      'address': addr.text,
                      'notes': notes.text,
                      'orderId': ty == 'delivery' ? oid : '',
                    });
                    if (!c.mounted) return;
                    set(() => busy = false);
                    if (err != null) {
                      toast(c, err);
                      return;
                    }
                    Navigator.pop(c);
                    _doneSheet(context, Icons.check_rounded, t('reqSent'), '${fmtD(day)}${slot.isNotEmpty ? ' · $slot' : ''}\n${t('reqSentSub')}');
                  },
            child: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(t('sendReq')),
          ),
        ]);
      }));
}

void _doneSheet(BuildContext context, IconData icon, String title, String sub, {bool bad = false}) {
  showSheet(context, (c) => Column(children: [
        Container(
          width: 76,
          height: 76,
          decoration: BoxDecoration(shape: BoxShape.circle, color: bad ? const Color(0xFFC62828) : const Color(0xFF1C9A4A)),
          child: Icon(icon, color: Colors.white, size: 40),
        ),
        const SizedBox(height: 14),
        Text(title, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800), textAlign: TextAlign.center),
        const SizedBox(height: 6),
        Text(sub, textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF6B6E76), height: 1.4)),
        const SizedBox(height: 18),
        FilledButton(style: bigButton(), onPressed: () => Navigator.pop(c), child: Text(t('ok'))),
      ]));
}

// ---------------- rate ----------------
void rateSheet(BuildContext context, AppState s, Map<String, dynamic> o) {
  var stars = 0;
  var busy = false;
  final comment = TextEditingController();
  showSheet(context, (c) => StatefulBuilder(builder: (c, set) {
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _head(c, t('rateTitle'), sub: Text('${str(o['ticket'])} · ${t('rateSub')}', style: const TextStyle(color: Color(0xFF868991)))),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(
              5,
              (i) => IconButton(
                iconSize: 46,
                onPressed: () => set(() => stars = i + 1),
                icon: Icon(Icons.star_rounded, color: i < stars ? const Color(0xFFF5A524) : const Color(0xFFDFE1E6)),
              ),
            ),
          ),
          TextField(controller: comment, maxLines: 3, decoration: field(t('rateComment'))),
          const SizedBox(height: 14),
          FilledButton(
            style: bigButton(),
            onPressed: stars == 0 || busy
                ? null
                : () async {
                    set(() => busy = true);
                    final err = await s.action('/api/c/rate', {'orderId': str(o['id']), 'stars': stars, 'comment': comment.text});
                    if (!c.mounted) return;
                    if (err != null) {
                      set(() => busy = false);
                      toast(c, err);
                      return;
                    }
                    Navigator.pop(c);
                    _doneSheet(context, Icons.star_rounded, t('thanks'), '');
                  },
            child: Text(t('send')),
          ),
        ]);
      }));
}

// ---------------- pay with mobile money ----------------
void paySheet(BuildContext context, AppState s, Map<String, dynamic> o) {
  final pay = (s.me?['pay'] as Map?) ?? {};
  final shop = (s.me?['shop'] as Map?) ?? {};
  if (pay['enabled'] != true) {
    showSheet(context, (c) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _head(c, '${t('pay')} ${money(o['bal'])}'),
          Text(t('payLater'), style: const TextStyle(color: Color(0xFF6B6E76))),
          const SizedBox(height: 10),
          if (str(shop['lipa']).isNotEmpty)
            Container(padding: const EdgeInsets.all(12), decoration: BoxDecoration(color: const Color(0xFFF6F7F9), borderRadius: BorderRadius.circular(14)), child: Text(str(shop['lipa']), style: const TextStyle(fontWeight: FontWeight.w700))),
          const SizedBox(height: 10),
          Text(t('payRef', {'t': str(o['ticket'])}), style: const TextStyle(color: Color(0xFF868991))),
          const SizedBox(height: 14),
          FilledButton(style: softButton(), onPressed: () => Navigator.pop(c), child: Text(t('close'))),
        ]));
    return;
  }
  final phone = TextEditingController(text: str(s.customer?['rawPhone']));
  var busy = false;
  String err = '';
  showSheet(context, (c) => StatefulBuilder(builder: (c, set) {
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _head(c, '${t('pay')} ${money(o['bal'])}'),
          Text('${t('payFor')} ${str(o['ticket'])}. ${t('payHow')}', style: const TextStyle(color: Color(0xFF6B6E76), height: 1.4)),
          if (pay['test'] == true) Padding(padding: const EdgeInsets.only(top: 8), child: Text(t('testMode'), style: const TextStyle(color: Color(0xFFC62828), fontWeight: FontWeight.w700))),
          const SizedBox(height: 14),
          TextField(controller: phone, keyboardType: TextInputType.phone, decoration: field(t('mmNumber'), hint: '07XX XXX XXX')),
          const SizedBox(height: 10),
          Wrap(spacing: 6, runSpacing: 6, children: ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'HaloPesa'].map((n) => Chip(label: Text(n, style: const TextStyle(fontSize: 12)))).toList()),
          if (err.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(err, style: const TextStyle(color: Color(0xFFC62828), fontWeight: FontWeight.w600))),
          const SizedBox(height: 14),
          FilledButton(
            style: bigButton(),
            onPressed: busy
                ? null
                : () async {
                    set(() {
                      busy = true;
                      err = '';
                    });
                    try {
                      final r = await s.api.post('/api/c/pay', {'orderId': str(o['id']), 'phone': phone.text});
                      if (!c.mounted) return;
                      Navigator.pop(c);
                      _waitSheet(context, s, o, str(r['ref']), r['amount']);
                    } on ApiError catch (e) {
                      set(() {
                        busy = false;
                        err = e.message;
                      });
                    }
                  },
            child: busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text('${t('pay')} ${money(o['bal'])}'),
          ),
        ]);
      }));
}

void _waitSheet(BuildContext context, AppState s, Map<String, dynamic> o, String ref, dynamic amount) {
  Timer? timer;
  var n = 0;
  var msg = t('waitingConf');
  showSheet(context, (c) => StatefulBuilder(builder: (c, set) {
        timer ??= Timer.periodic(const Duration(seconds: 3), (tm) async {
          n++;
          try {
            final st = await s.api.get('/api/c/pay/$ref');
            final status = str(st['status']);
            if (status == 'paid') {
              tm.cancel();
              await s.refresh();
              if (!c.mounted) return;
              Navigator.pop(c);
              _doneSheet(context, Icons.check_rounded, t('paidTitle', {'a': money(st['amount'])}), t('thanksUpdated', {'t': str(st['ticket'])}));
            } else if (status == 'failed' || status == 'short') {
              tm.cancel();
              if (!c.mounted) return;
              Navigator.pop(c);
              _doneSheet(context, Icons.close_rounded, t('notDone'), t('noMoney'), bad: true);
            } else if (n > 60) {
              tm.cancel();
              if (c.mounted) set(() => msg = t('stillWaiting'));
            }
          } catch (_) {}
        });
        return Column(children: [
          const SizedBox(height: 10),
          SizedBox(width: 56, height: 56, child: CircularProgressIndicator(strokeWidth: 5, color: co.accent)),
          const SizedBox(height: 18),
          Text(t('checkPhone'), style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          Text(t('enterPin', {'a': money(amount), 't': str(o['ticket'])}), textAlign: TextAlign.center, style: const TextStyle(color: Color(0xFF6B6E76))),
          const SizedBox(height: 8),
          Text(msg, style: const TextStyle(color: Color(0xFF868991), fontSize: 13)),
          const SizedBox(height: 16),
          FilledButton(style: softButton(), onPressed: () => Navigator.pop(c), child: Text(t('close'))),
        ]);
      })).whenComplete(() => timer?.cancel());
}
