import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// The website the app books through (its /api/app/* routes, the same booking rules as the site).
/// Build with --dart-define=SITE=https://... for the live clinic.
const String site = String.fromEnvironment('SITE', defaultValue: 'https://royal-medics-client-demo.vercel.app');

/// In a browser preview the page and the API share one origin (a local proxy), so paths stay relative.
String get _base => kIsWeb ? '' : site;

class ApiError implements Exception {
  ApiError(this.code, this.message, [this.fields = const {}]);
  final String code;
  final String message;
  final Map<String, String> fields;
  @override
  String toString() => message;
}

const _offline = 'No internet connection. Check your Wi-Fi or mobile data and try again.';
const _timeout = Duration(seconds: 20);

Future<dynamic> _call(String method, String path, [Object? body]) async {
  final req = http.Request(method, Uri.parse('$_base$path'));
  if (body != null) {
    req.headers['content-type'] = 'application/json';
    req.body = jsonEncode(body);
  }
  http.Response res;
  try {
    res = await http.Response.fromStream(await req.send().timeout(_timeout));
  } on TimeoutException {
    throw ApiError('OFFLINE', 'The clinic did not answer in time. Please try again.');
  } catch (_) {
    throw ApiError('OFFLINE', _offline);
  }
  dynamic json;
  try {
    json = jsonDecode(utf8.decode(res.bodyBytes));
  } catch (_) {
    json = null;
  }
  if (json is Map && json['ok'] == false) {
    final f = <String, String>{};
    if (json['fields'] is Map) (json['fields'] as Map).forEach((k, v) => f['$k'] = '$v');
    var msg = (json['message'] as String?) ?? 'Something went wrong. Please try again.';
    final wait = int.tryParse(res.headers['retry-after'] ?? '');
    if (res.statusCode == 429 && wait != null && !msg.contains('minute')) {
      msg = '$msg Please try again in ${(wait / 60).ceil()} minute${wait > 60 ? 's' : ''}.';
    }
    throw ApiError((json['error'] as String?) ?? 'UNKNOWN', msg, f);
  }
  if (res.statusCode >= 400) {
    throw ApiError('UNKNOWN', 'Something went wrong. Please try again.');
  }
  if (json is Map && json['ok'] == true) return json['data'];
  return json;
}

List<String> _strs(dynamic v) => v is List ? v.map((e) => '$e').toList() : const [];

class Service {
  Service.fromJson(Map<String, dynamic> j)
      : slug = j['slug'] as String,
        name = j['name'] as String,
        category = j['category'] as String?,
        summary = (j['summary'] as String?) ?? '',
        highlights = _strs(j['highlights']),
        durationMin = (j['durationMin'] as num).toInt(),
        priceCents = (j['priceCents'] as num).toInt(),
        priceText = j['priceText'] as String?,
        paymentMode = j['paymentMode'] as String,
        eligibilityNote = j['eligibilityNote'] as String?,
        preVisit = j['preVisit'] as String?;
  final String slug, name, summary, paymentMode;
  final String? category, priceText, eligibilityNote, preVisit;
  final List<String> highlights;
  final int durationMin, priceCents;
}

class PackageItem {
  PackageItem.fromJson(Map<String, dynamic> j)
      : slug = j['slug'] as String,
        group = j['group'] as String,
        name = j['name'] as String,
        tagline = (j['tagline'] as String?) ?? '',
        duration = (j['duration'] as String?) ?? '',
        price = (j['price'] as String?) ?? '',
        summary = (j['summary'] as String?) ?? '',
        intro = _strs(j['intro']),
        variants = ((j['variants'] as List?) ?? [])
            .map((v) => (label: '${v['label']}', price: '${v['price']}'))
            .toList(),
        included = ((j['included'] as List?) ?? [])
            .map((v) => (title: v['title'] as String?, items: _strs(v['items'])))
            .toList(),
        tier = j['tier'] as String?,
        popular = j['popular'] == true;
  final String slug, group, name, tagline, duration, price, summary;
  final String? tier;
  final bool popular;
  final List<String> intro;
  final List<({String label, String price})> variants;
  final List<({String? title, List<String> items})> included;
}

class Clinic {
  Clinic.fromJson(Map<String, dynamic> j)
      : name = j['name'] as String,
        address = j['address'] as String?,
        town = (j['town'] as String?) ?? '',
        phones = _strs(j['phones']),
        email = (j['email'] as String?) ?? '',
        directionsUrl = j['directionsUrl'] as String?,
        accessibility = (j['accessibility'] as String?) ?? '',
        hours = ((j['hours'] as List?) ?? [])
            .map((h) => (
                  weekday: (h['weekday'] as num).toInt(),
                  ranges: ((h['ranges'] as List?) ?? [])
                      .map((r) => ((r[0] as num).toInt(), (r[1] as num).toInt()))
                      .toList(),
                ))
            .toList(),
        closures = ((j['closures'] as List?) ?? [])
            .map((c) => (start: '${c['startDate']}', end: '${c['endDate']}', partial: c['partial'] == true))
            .toList();
  final String name, town, email, accessibility;
  final String? address, directionsUrl;
  final List<String> phones;
  final List<({int weekday, List<(int, int)> ranges})> hours;
  final List<({String start, String end, bool partial})> closures;
}

class Catalogue {
  Catalogue.fromJson(Map<String, dynamic> j)
      : demo = j['demo'] == true,
        onlinePayments = j['onlinePayments'] == true,
        clinic = Clinic.fromJson(j['clinic'] as Map<String, dynamic>),
        categories = ((j['categories'] as List?) ?? [])
            .map((c) => (slug: '${c['slug']}', name: '${c['name']}', blurb: c['blurb'] as String?))
            .toList(),
        services = ((j['services'] as List?) ?? []).map((s) => Service.fromJson(s as Map<String, dynamic>)).toList(),
        packageGroups = ((j['packageGroups'] as List?) ?? [])
            .map((g) => (key: '${g['key']}', name: '${g['name']}', blurb: '${g['blurb'] ?? ''}'))
            .toList(),
        packages =
            ((j['packages'] as List?) ?? []).map((p) => PackageItem.fromJson(p as Map<String, dynamic>)).toList();
  final bool demo, onlinePayments;
  final Clinic clinic;
  final List<({String slug, String name, String? blurb})> categories;
  final List<Service> services;
  final List<({String key, String name, String blurb})> packageGroups;
  final List<PackageItem> packages;

  Service? service(String slug) => services.where((s) => s.slug == slug).firstOrNull;
}

class Slot {
  Slot(this.label, this.start);
  final String label; // clinic local time, e.g. "18:15"
  final String start; // ISO instant
}

class Availability {
  Availability.fromJson(Map<String, dynamic> j)
      : days = ((j['days'] as List?) ?? [])
            .map((d) => (date: '${d['date']}', count: (d['count'] as num).toInt(), open: d['open'] == true))
            .toList(),
        slots = ((j['slots'] as Map?) ?? {}).map(
          (k, v) => MapEntry('$k', (v as List).map((s) => Slot('${s['t']}', '${s['start']}')).toList()),
        );
  final List<({String date, int count, bool open})> days;
  final Map<String, List<Slot>> slots;
}

class Hold {
  Hold.fromJson(Map<String, dynamic> j)
      : token = j['token'] as String,
        expiresAt = DateTime.parse(j['expiresAt'] as String),
        startsAt = j['startsAt'] as String,
        doctorName = (j['doctorName'] as String?) ?? '',
        serviceSlug = (j['serviceSlug'] as String?) ?? '';
  final String token, startsAt, doctorName, serviceSlug;
  DateTime expiresAt;
}

const _catalogueKey = 'rm.catalogue';

/// The catalogue, with the last copy kept on the phone for when it is offline.
Future<({Catalogue data, bool offline})> loadCatalogue() async {
  final prefs = await SharedPreferences.getInstance();
  try {
    final raw = await _call('GET', '/api/app/catalogue') as Map<String, dynamic>;
    await prefs.setString(_catalogueKey, jsonEncode(raw));
    return (data: Catalogue.fromJson(raw), offline: false);
  } on ApiError {
    final cached = prefs.getString(_catalogueKey);
    if (cached != null) {
      return (data: Catalogue.fromJson(jsonDecode(cached) as Map<String, dynamic>), offline: true);
    }
    rethrow;
  }
}

Future<Availability> getAvailability(String service, String from, {int days = 31}) async =>
    Availability.fromJson(await _call(
      'GET',
      '/api/availability?service=${Uri.encodeQueryComponent(service)}&from=$from&days=$days',
    ) as Map<String, dynamic>);

Future<Hold> holdTime(String serviceSlug, String start, {String? previousToken}) async =>
    Hold.fromJson(await _call('POST', '/api/app/hold', {
      'serviceSlug': serviceSlug,
      'doctorId': 'any',
      'start': start,
      'previousToken': ?previousToken,
    }) as Map<String, dynamic>);

Future<DateTime> extendHold(String token) async {
  final d = await _call('PATCH', '/api/app/hold', {'token': token}) as Map<String, dynamic>;
  return DateTime.parse(d['expiresAt'] as String);
}

Future<void> releaseHold(String token) async {
  try {
    await _call('DELETE', '/api/app/hold', {'token': token});
  } catch (_) {
    // Best effort: an unreleased hold expires on its own after 10 minutes.
  }
}

Future<List<Map<String, dynamic>>> getQuestions(String token) async {
  final d = await _call('POST', '/api/app/questions', {'token': token}) as Map<String, dynamic>;
  return ((d['questionnaires'] as List?) ?? []).cast<Map<String, dynamic>>();
}

/// Same rules as booking (phone, Eircode, guardian for under-18s). Returns the cleaned details.
Future<Map<String, dynamic>> checkDetails(Map<String, Object?> patient) async {
  final d = await _call('POST', '/api/app/check-details', {'patient': patient}) as Map<String, dynamic>;
  return d['patient'] as Map<String, dynamic>;
}

typedef BookResult = ({bool confirmed, String url});

Future<BookResult> book(String holdToken, Map<String, Object?> input) async {
  final d = await _call('POST', '/api/app/book', {'holdToken': holdToken, ...input}) as Map<String, dynamic>;
  return d['kind'] == 'confirmed'
      ? (confirmed: true, url: d['manageUrl'] as String)
      : (confirmed: false, url: d['url'] as String);
}
