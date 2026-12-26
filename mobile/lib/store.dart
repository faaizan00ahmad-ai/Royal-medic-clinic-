import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// A visit booked from this phone. Health answers are never stored on the phone.
class SavedBooking {
  SavedBooking({
    required this.id,
    required this.serviceName,
    required this.startsAt,
    required this.dayLabel,
    required this.timeLabel,
    required this.durationMin,
    required this.doctorName,
    required this.patientName,
    required this.price,
    required this.payAtClinic,
    this.manageUrl,
    this.checkoutUrl,
  });
  factory SavedBooking.fromJson(Map<String, dynamic> j) => SavedBooking(
        id: j['id'] as String,
        serviceName: j['serviceName'] as String,
        startsAt: j['startsAt'] as String,
        dayLabel: j['dayLabel'] as String,
        timeLabel: j['timeLabel'] as String,
        durationMin: (j['durationMin'] as num).toInt(),
        doctorName: (j['doctorName'] as String?) ?? '',
        patientName: (j['patientName'] as String?) ?? '',
        price: (j['price'] as String?) ?? '',
        payAtClinic: j['payAtClinic'] == true,
        manageUrl: j['manageUrl'] as String?,
        checkoutUrl: j['checkoutUrl'] as String?,
      );
  final String id, serviceName, startsAt, dayLabel, timeLabel, doctorName, patientName, price;
  final int durationMin;
  final bool payAtClinic;
  final String? manageUrl, checkoutUrl;

  bool get upcoming => DateTime.parse(startsAt).add(Duration(minutes: durationMin)).isAfter(DateTime.now());

  Map<String, dynamic> toJson() => {
        'id': id,
        'serviceName': serviceName,
        'startsAt': startsAt,
        'dayLabel': dayLabel,
        'timeLabel': timeLabel,
        'durationMin': durationMin,
        'doctorName': doctorName,
        'patientName': patientName,
        'price': price,
        'payAtClinic': payAtClinic,
        'manageUrl': manageUrl,
        'checkoutUrl': checkoutUrl,
      };
}

const _bookingsKey = 'rm.bookings';
const _detailsKey = 'rm.details';

Future<List<SavedBooking>> savedBookings() async {
  final raw = (await SharedPreferences.getInstance()).getString(_bookingsKey);
  if (raw == null) return [];
  final list = (jsonDecode(raw) as List).map((e) => SavedBooking.fromJson(e as Map<String, dynamic>)).toList();
  list.sort((a, b) => a.startsAt.compareTo(b.startsAt));
  return list;
}

Future<void> _write(List<SavedBooking> list) async =>
    (await SharedPreferences.getInstance()).setString(_bookingsKey, jsonEncode(list.map((b) => b.toJson()).toList()));

Future<void> addBooking(SavedBooking b) async => _write([...(await savedBookings()).where((x) => x.id != b.id), b]);

Future<void> removeBooking(String id) async => _write((await savedBookings()).where((x) => x.id != id).toList());

/// Contact and address details the patient chose to keep on this phone (never health data).
const rememberedFields = [
  'firstName', 'lastName', 'dateOfBirth', 'sexAtBirth', 'mobile', 'email', //
  'addressLine1', 'addressLine2', 'town', 'eircode',
];

Future<Map<String, String>> savedDetails() async {
  final raw = (await SharedPreferences.getInstance()).getString(_detailsKey);
  if (raw == null) return {};
  return (jsonDecode(raw) as Map).map((k, v) => MapEntry('$k', '$v'));
}

Future<void> saveDetails(Map<String, String> d) async => (await SharedPreferences.getInstance())
    .setString(_detailsKey, jsonEncode({for (final k in rememberedFields) if ((d[k] ?? '').isNotEmpty) k: d[k]}));

Future<void> forgetDetails() async => (await SharedPreferences.getInstance()).remove(_detailsKey);
