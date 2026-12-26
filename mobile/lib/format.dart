/// Formatting helpers. Clinic times come from the API already in Irish local time ("18:15").
library;

const weekdaysShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const weekdaysLong = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

String euro(int cents) {
  final whole = cents ~/ 100;
  final rest = cents % 100;
  return rest == 0 ? '€$whole' : '€$whole.${rest.toString().padLeft(2, '0')}';
}

String priceLabel(int cents, String? text) => text ?? (cents == 0 ? 'Free' : euro(cents));

DateTime parseDay(String ymd) {
  final p = ymd.split('-').map(int.parse).toList();
  return DateTime.utc(p[0], p[1], p[2]);
}

String ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Today's date on the phone (the app is used in Ireland).
String today() => ymd(DateTime.now());

String addDays(String day, int n) => ymd(parseDay(day).add(Duration(days: n)));

/// "Sat 2 Jan"
String dayShort(String day) {
  final d = parseDay(day);
  return '${weekdaysShort[d.weekday - 1]} ${d.day} ${months[d.month - 1]}';
}

/// "Saturday 2 January 2027"
String dayLong(String day) {
  const full = [
    'January', 'February', 'March', 'April', 'May', 'June', //
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  final d = parseDay(day);
  return '${weekdaysLong[d.weekday - 1]} ${d.day} ${full[d.month - 1]} ${d.year}';
}

/// "Today", "Tomorrow" or "Sat 2 Jan".
String dayRelative(String day) {
  final t = today();
  if (day == t) return 'Today';
  if (day == addDays(t, 1)) return 'Tomorrow';
  return dayShort(day);
}

String hhmm(int minutes) => '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';

String telHref(String phone) {
  final digits = phone.replaceAll(RegExp(r'[^\d+]'), '');
  return digits.startsWith('0') ? 'tel:+353${digits.substring(1)}' : 'tel:$digits';
}

String greeting() {
  final h = DateTime.now().hour;
  return h < 12 ? 'Good morning' : (h < 18 ? 'Good afternoon' : 'Good evening');
}

/// Whole years between a date of birth and today.
int ageOn(String dob, String on) {
  final b = parseDay(dob);
  final t = parseDay(on);
  var a = t.year - b.year;
  if (t.month < b.month || (t.month == b.month && t.day < b.day)) a--;
  return a;
}

/// "Did you mean …?" for common email domain typos. Mirrors src/lib/email-typo.ts on the website.
String? suggestEmail(String input) {
  const domains = [
    'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.co.uk', 'outlook.com', 'outlook.ie', //
    'live.com', 'live.ie', 'yahoo.com', 'yahoo.co.uk', 'yahoo.ie', 'icloud.com', 'me.com', //
    'eircom.net', 'aol.com', 'protonmail.com', 'proton.me',
  ];
  final email = input.trim().toLowerCase();
  final at = email.lastIndexOf('@');
  if (at < 1 || at == email.length - 1) return null;
  final local = email.substring(0, at);
  final domain = email.substring(at + 1);
  if (domains.contains(domain)) return null;
  String? best;
  var bestD = 3;
  for (final d in domains) {
    final dist = _distance(domain, d);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  if (best != null && bestD <= (domain.length > 6 ? 2 : 1)) return '$local@$best';
  final fixes = <RegExp, String>{
    RegExp(r'\.(con|cpm|cim|comm|vom|xom|co,|cm|om)$'): '.com',
    RegExp(r'\.(i\.e|ei)$'): '.ie',
    RegExp(r'\.(nett|nte)$'): '.net',
  };
  for (final e in fixes.entries) {
    if (e.key.hasMatch(domain)) return '$local@${domain.replaceFirst(e.key, e.value)}';
  }
  return null;
}

int _distance(String a, String b) {
  if ((a.length - b.length).abs() > 2) return 3;
  final row = List<int>.generate(b.length + 1, (i) => i);
  for (var i = 1; i <= a.length; i++) {
    var prev = row[0];
    row[0] = i;
    for (var j = 1; j <= b.length; j++) {
      final cur = row[j];
      final cost = a[i - 1] == b[j - 1] ? 0 : 1;
      row[j] = [row[j] + 1, row[j - 1] + 1, prev + cost].reduce((x, y) => x < y ? x : y);
      prev = cur;
    }
  }
  return row[b.length];
}
