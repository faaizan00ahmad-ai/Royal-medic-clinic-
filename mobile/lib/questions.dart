/// Health questionnaires: the same rules as src/lib/questionnaire/evaluate.ts on the website
/// (show-if conditions, required answers, safety messages). The server checks everything again.
library;

typedef Answers = Map<String, Object>;
typedef PatientContext = Map<String, Object?>;

class QOption {
  QOption(this.value, this.label, this.exclusive);
  final String value, label;
  final bool exclusive;
}

class RedFlag {
  RedFlag(Map<String, dynamic> j)
      : equals = (j['when'] as Map)['equals'] as String?,
        inList = ((j['when'] as Map)['in'] as List?)?.map((e) => '$e').toList(),
        gte = ((j['when'] as Map)['gte'] as num?)?.toInt(),
        severity = j['severity'] as String,
        message = j['message'] as String;
  final String? equals;
  final List<String>? inList;
  final int? gte;
  final String severity, message;
}

class Question {
  Question(Map<String, dynamic> j)
      : key = j['key'] as String,
        type = j['type'] as String,
        label = j['label'] as String,
        help = j['helpText'] as String?,
        required = j['required'] == true,
        options = ((j['options'] as List?) ?? [])
            .map((o) => QOption('${o['value']}', '${o['label']}', o['exclusive'] == true))
            .toList(),
        showIf = j['showIf'] as Map<String, dynamic>?,
        redFlag = j['redFlag'] == null ? null : RedFlag(j['redFlag'] as Map<String, dynamic>),
        min = (j['minValue'] as num?)?.toInt() ?? 0,
        max = (j['maxValue'] as num?)?.toInt() ?? 10;
  final String key, type, label;
  final String? help;
  final bool required;
  final List<QOption> options;
  final Map<String, dynamic>? showIf;
  final RedFlag? redFlag;
  final int min, max;
}

class Section {
  Section(Map<String, dynamic> j)
      : title = j['title'] as String,
        description = (j['description'] as String?) ?? '',
        questions = ((j['questions'] as List?) ?? []).map((q) => Question(q as Map<String, dynamic>)).toList();
  final String title, description;
  final List<Question> questions;
}

class Questionnaire {
  Questionnaire(Map<String, dynamic> j)
      : versionId = j['versionId'] as String,
        title = (j['title'] as String?) ?? '',
        sections = ((j['sections'] as List?) ?? []).map((s) => Section(s as Map<String, dynamic>)).toList();
  final String versionId, title;
  final List<Section> sections;
}

String? ageBand(int? age) {
  if (age == null) return null;
  if (age < 12) return 'child';
  if (age < 16) return 'young-teen';
  if (age < 18) return 'older-teen';
  return 'adult';
}

Object? _valueOf(String id, Answers a, PatientContext ctx) {
  if (id.startsWith('patient.')) {
    final v = ctx[id.substring(8)];
    return v == null ? null : (v is int ? v : '$v');
  }
  return a[id];
}

bool isEmptyAnswer(Object? v) =>
    v == null || (v is String && v.trim().isEmpty) || (v is List && v.isEmpty);

bool _eq(Object? v, String t) => v != null && (v is List ? v.contains(t) : '$v' == t);
bool _in(Object? v, List<String> l) => v != null && (v is List ? v.any((x) => l.contains(x)) : l.contains('$v'));

bool evalShowIf(Map<String, dynamic>? rule, Answers a, PatientContext ctx) {
  if (rule == null) return true;
  if (rule['all'] is List) {
    return (rule['all'] as List).every((r) => evalShowIf(r as Map<String, dynamic>, a, ctx));
  }
  final v = _valueOf(rule['questionId'] as String, a, ctx);
  if (rule.containsKey('equals')) return _eq(v, '${rule['equals']}');
  return _in(v, ((rule['in'] as List?) ?? []).map((e) => '$e').toList());
}

bool redFlagMatches(RedFlag? f, Object? v) {
  if (f == null || isEmptyAnswer(v)) return false;
  if (f.equals != null && _eq(v, f.equals!)) return true;
  if (f.inList != null && _in(v, f.inList!)) return true;
  if (f.gte != null && v is int && v >= f.gte!) return true;
  return false;
}

/// Visible questions in order, so a question hidden upstream also hides those that depend on it.
Set<String> visibleKeys(List<Section> sections, Answers a, PatientContext ctx) {
  final visible = <String>{};
  final effective = <String, Object>{};
  for (final s in sections) {
    for (final q in s.questions) {
      if (evalShowIf(q.showIf, effective, ctx)) {
        visible.add(q.key);
        final v = a[q.key];
        if (v != null) effective[q.key] = v;
      }
    }
  }
  return visible;
}

/// Required answers that are missing, and only visible answers kept (as the server does).
({Answers clean, Map<String, String> errors}) checkAnswers(List<Section> sections, Answers a, PatientContext ctx) {
  final visible = visibleKeys(sections, a, ctx);
  final clean = <String, Object>{};
  final errors = <String, String>{};
  for (final s in sections) {
    for (final q in s.questions) {
      if (!visible.contains(q.key)) continue;
      final v = a[q.key];
      if (isEmptyAnswer(v)) {
        if (q.required && q.type != 'FILE') errors[q.key] = 'This question needs an answer.';
        continue;
      }
      if (q.type == 'FILE') continue;
      clean[q.key] = v!;
    }
  }
  return (clean: clean, errors: errors);
}
