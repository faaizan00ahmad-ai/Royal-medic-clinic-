import 'package:flutter_test/flutter_test.dart';

import 'package:royal_medics/format.dart';
import 'package:royal_medics/questions.dart';

void main() {
  test('prices and dates read as the website shows them', () {
    expect(euro(6500), '€65');
    expect(euro(4550), '€45.50');
    expect(priceLabel(4000, 'From €40'), 'From €40');
    expect(dayShort('2027-01-02'), 'Sat 2 Jan');
    expect(ageOn('2010-06-15', '2026-06-14'), 15);
    expect(ageOn('2010-06-15', '2026-06-15'), 16);
  });

  test('email typo suggestion matches the website', () {
    expect(suggestEmail('aoife@gmial.com'), 'aoife@gmail.com');
    expect(suggestEmail('Aoife@Gmail.con'), 'aoife@gmail.com');
    expect(suggestEmail('info@clinic.con'), 'info@clinic.com');
    expect(suggestEmail('aoife@gmail.com'), isNull);
    expect(suggestEmail('me@tcd.ie'), isNull);
  });

  test('questionnaire rules: show-if, required, red flags, exclusive answers kept clean', () {
    final sections = [
      Section({
        'title': 'About you',
        'questions': [
          {'key': 'pregnant', 'type': 'YESNO', 'label': 'Pregnant?', 'required': true,
            'showIf': {'questionId': 'patient.sexAtBirth', 'equals': 'FEMALE'}},
          {'key': 'weeks', 'type': 'TEXT', 'label': 'How many weeks?', 'required': true,
            'showIf': {'questionId': 'pregnant', 'equals': 'yes'}},
          {'key': 'pain', 'type': 'SCALE', 'label': 'Pain', 'minValue': 0, 'maxValue': 10,
            'redFlag': {'when': {'gte': 8}, 'severity': 'urgent', 'message': 'Severe pain'}},
        ],
      }),
    ];
    final male = {'sexAtBirth': 'MALE'};
    final female = {'sexAtBirth': 'FEMALE'};
    expect(visibleKeys(sections, {}, male), {'pain'});
    expect(checkAnswers(sections, {}, female).errors.keys, ['pregnant']);
    final r = checkAnswers(sections, {'pregnant': 'no', 'weeks': '12'}, female);
    expect(r.errors, isEmpty);
    expect(r.clean.containsKey('weeks'), isFalse, reason: 'hidden answers are dropped');
    final pain = sections.first.questions.last;
    expect(redFlagMatches(pain.redFlag, 9), isTrue);
    expect(redFlagMatches(pain.redFlag, 3), isFalse);
  });
}
