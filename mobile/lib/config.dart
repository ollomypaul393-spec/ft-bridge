import 'package:flutter/material.dart';

/// Which shop this build is for: flutter build apk --dart-define=CO=ft  (or ht)
const String kCo = String.fromEnvironment('CO', defaultValue: 'ft');

class Company {
  final String id, short, name, brand, tagline, base, scheme, icon, logo;
  final Color nav, nav2, accent, accentDk, gold, soft, ink, bg;
  const Company({
    required this.id,
    required this.short,
    required this.name,
    required this.brand,
    required this.tagline,
    required this.base,
    required this.scheme,
    required this.icon,
    required this.logo,
    required this.nav,
    required this.nav2,
    required this.accent,
    required this.accentDk,
    required this.gold,
    required this.soft,
    required this.ink,
    required this.bg,
  });
}

const Company ftCompany = Company(
  id: 'ft',
  short: 'FT',
  name: 'Fast Technology Dry Cleaner',
  brand: 'Fast Technology',
  tagline: 'Dry cleaning, washing and ironing · Dodoma',
  base: String.fromEnvironment('BASE_FT', defaultValue: 'https://fast-technology-8z1g.onrender.com'),
  scheme: 'ftcustomer',
  icon: 'assets/icon-ft.png',
  logo: 'assets/icon-ft.png',
  nav: Color(0xFF0E0E0E),
  nav2: Color(0xFF1C1A14),
  accent: Color(0xFFC9A227),
  accentDk: Color(0xFFB8921F),
  gold: Color(0xFFD4AF37),
  soft: Color(0xFFF8F0D8),
  ink: Color(0xFF111111),
  bg: Color(0xFFF7F6F2),
);

const Company htCompany = Company(
  id: 'ht',
  short: 'HT',
  name: 'High Technology Laundry & Dry Cleaners',
  brand: 'High Technology',
  tagline: 'Your clothes, Our Care.',
  base: String.fromEnvironment('BASE_HT', defaultValue: 'https://hightechnology.onrender.com'),
  scheme: 'htcustomer',
  icon: 'assets/icon-ht.png',
  logo: 'assets/logo-ht.png',
  nav: Color(0xFF02508F),
  nav2: Color(0xFF0368BA),
  accent: Color(0xFFEE7C23),
  accentDk: Color(0xFFC9620F),
  gold: Color(0xFFFFA65C),
  soft: Color(0xFFFFF1E5),
  ink: Color(0xFFFFFFFF),
  bg: Color(0xFFF3F7FC),
);

const Company co = kCo == 'ht' ? htCompany : ftCompany;
