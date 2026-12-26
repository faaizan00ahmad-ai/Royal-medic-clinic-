import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../format.dart';
import '../questions.dart';
import '../store.dart';
import '../ui.dart';

enum Step { service, time, who, details, questions, review, done }

const _stepTitles = {
  Step.service: 'Choose a service',
  Step.time: 'Choose a time',
  Step.who: 'Who is the appointment for?',
  Step.details: 'Patient details',
  Step.questions: 'Health questions',
  Step.review: 'Check and confirm',
  Step.done: 'Booked',
};

const _relationships = {
  'PARENT': 'My child (I am the parent)',
  'GUARDIAN': 'Someone I am the legal guardian of',
  'CARER': 'Someone I care for',
  'SPOUSE_PARTNER': 'My spouse or partner',
  'OTHER': 'Someone else',
};

const _covers = {
  'NONE': 'None / paying privately',
  'MEDICAL_CARD': 'Medical card',
  'GP_VISIT_CARD': 'GP visit card',
  'PRIVATE_INSURANCE': 'Private health insurance',
};

/// The booking journey. Same rules as the website: the time is held (clinic setting) while the
/// patient fills in the rest, and the server checks everything again on confirm.
class BookingFlow extends StatefulWidget {
  const BookingFlow({super.key, required this.catalogue, this.initialService});
  final Catalogue catalogue;
  final String? initialService;
  @override
  State<BookingFlow> createState() => _BookingFlowState();
}

class _BookingFlowState extends State<BookingFlow> {
  late Step step;
  Service? service;

  // Time
  Availability? avail;
  String from = today();
  String? day;
  bool loadingTimes = false;
  String? timesError;
  String? holdingStart;
  Hold? hold;
  Timer? ticker;
  Duration left = Duration.zero;
  bool extending = false;
  String? timeNotice;

  // Who and details
  String relationship = 'SELF';
  final c = <String, TextEditingController>{};
  String dob = '';
  String sex = '';
  String cover = 'NONE';
  bool interpreter = false;
  bool remember = true;
  Map<String, String> errors = {};
  bool checking = false;

  // Questions
  List<Questionnaire>? forms;
  String? formsError;
  final answers = <String, Answers>{};
  final qText = <String, TextEditingController>{};
  Map<String, String> qErrors = {};
  final qKeys = <String, GlobalKey>{};

  // Review
  String pay = 'ONLINE';
  final consents = <String, bool>{'emergency': false, 'privacy': false, 'terms': false, 'comms': false, 'health': false};
  bool marketing = false;
  bool submitting = false;
  String? submitError;
  BookResult? result;

  static const _fields = [
    'firstName', 'lastName', 'mobile', 'email', 'addressLine1', 'addressLine2', 'town', 'eircode', //
    'coverDetails', 'guardianName', 'guardianRelationship', 'guardianPhone', 'guardianEmail',
  ];

  TextEditingController _c(String k) => c.putIfAbsent(k, TextEditingController.new);

  @override
  void initState() {
    super.initState();
    for (final k in _fields) {
      _c(k).addListener(() {
        if (k == 'email') setState(() {});
      });
    }
    service = widget.initialService == null ? null : widget.catalogue.service(widget.initialService!);
    step = service == null ? Step.service : Step.time;
    if (service != null) _loadTimes();
    ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  @override
  void dispose() {
    ticker?.cancel();
    for (final x in [...c.values, ...qText.values]) {
      x.dispose();
    }
    super.dispose();
  }

  // ---------- hold timer ----------

  void _tick() {
    final h = hold;
    if (h == null || step == Step.done) return;
    final l = h.expiresAt.difference(DateTime.now());
    if (l <= Duration.zero) {
      setState(() {
        hold = null;
        left = Duration.zero;
        timeNotice = 'Your held time was released because the booking was not finished. Please choose a time again.';
        step = Step.time;
      });
      _loadTimes();
      return;
    }
    setState(() => left = l);
    // Keep the time while the patient is still filling in the form.
    if (l < const Duration(minutes: 3) && !extending && step.index > Step.time.index) {
      extending = true;
      extendHold(h.token).then((exp) => h.expiresAt = exp).catchError((_) => h.expiresAt).whenComplete(() => extending = false);
    }
  }

  // ---------- navigation ----------

  void _go(Step s) {
    FocusScope.of(context).unfocus();
    setState(() => step = s);
  }

  void _back() {
    switch (step) {
      case Step.service:
      case Step.done:
        _close();
      case Step.time:
        if (widget.initialService == null) {
          _go(Step.service);
        } else {
          _close();
        }
      default:
        _go(Step.values[step.index - 1]);
    }
  }

  Future<void> _close() async {
    if (step == Step.done) {
      Navigator.pop(context, true);
      return;
    }
    if (hold != null || step.index > Step.time.index) {
      final leave = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Stop booking?'),
          content: const Text('Your held time will be released and the details you typed will be cleared.'),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep booking')),
            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Stop')),
          ],
        ),
      );
      if (leave != true) return;
      if (hold != null) unawaited(releaseHold(hold!.token));
    }
    if (mounted) Navigator.pop(context, false);
  }

  // ---------- time ----------

  Future<void> _loadTimes() async {
    final s = service;
    if (s == null) return;
    setState(() {
      loadingTimes = true;
      timesError = null;
    });
    try {
      final a = await getAvailability(s.slug, from);
      final firstOpen = a.days.where((d) => (a.slots[d.date] ?? []).isNotEmpty).firstOrNull?.date;
      setState(() {
        avail = a;
        if (day == null || (a.slots[day] ?? []).isEmpty) day = firstOpen;
      });
    } on ApiError catch (e) {
      setState(() => timesError = e.message);
    } finally {
      if (mounted) setState(() => loadingTimes = false);
    }
  }

  Future<void> _pickTime(Slot slot) async {
    setState(() {
      holdingStart = slot.start;
      timeNotice = null;
    });
    try {
      final h = await holdTime(service!.slug, slot.start, previousToken: hold?.token);
      HapticFeedback.selectionClick();
      setState(() {
        hold = h;
        left = h.expiresAt.difference(DateTime.now());
      });
      if (relationship == 'SELF') await _prefill();
      _go(Step.who);
    } on ApiError catch (e) {
      setState(() => timeNotice = e.code == 'SLOT_TAKEN' ? 'Someone has just taken that time. Please choose another.' : e.message);
      if (e.code == 'SLOT_TAKEN') _loadTimes();
    } finally {
      if (mounted) setState(() => holdingStart = null);
    }
  }

  // ---------- details ----------

  Future<void> _prefill() async {
    final d = await savedDetails();
    if (d.isEmpty) return;
    for (final k in _fields) {
      if (d[k] != null && _c(k).text.isEmpty) _c(k).text = d[k]!;
    }
    setState(() {
      final saved = d['dateOfBirth'] ?? '';
      if (dob.isEmpty && RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(saved)) {
        dob = saved;
        final parts = saved.split('-');
        _c('dobYear').text = parts[0];
        dobMonth = int.parse(parts[1]);
        _c('dobDay').text = '${int.parse(parts[2])}';
      }
      if (sex.isEmpty) sex = d['sexAtBirth'] ?? '';
    });
  }

  int? get age => dob.isEmpty ? null : ageOn(dob, today());
  bool get minor => (age ?? 99) < 18;
  bool get medicalCard => cover == 'MEDICAL_CARD' || cover == 'GP_VISIT_CARD';

  Map<String, Object?> _patient() {
    final p = <String, Object?>{};
    for (final k in _fields) {
      final v = _c(k).text.trim();
      if (v.isNotEmpty) p[k] = v;
    }
    if (!minor) {
      for (final k in ['guardianName', 'guardianRelationship', 'guardianPhone', 'guardianEmail']) {
        p.remove(k);
      }
    }
    if (cover == 'NONE') p.remove('coverDetails');
    p['dateOfBirth'] = dob;
    p['sexAtBirth'] = sex;
    p['coverType'] = cover;
    p['interpreterRequired'] = interpreter;
    return p;
  }

  Future<void> _checkDetails() async {
    final e = <String, String>{};
    for (final k in ['firstName', 'lastName', 'mobile', 'email', 'addressLine1', 'town', 'eircode']) {
      if (_c(k).text.trim().isEmpty) e[k] = 'Please fill in this field.';
    }
    if (dob.isEmpty) e['dateOfBirth'] = 'Please enter a valid date of birth (day, month and year).';
    if (sex.isEmpty) e['sexAtBirth'] = 'Please choose.';
    if (e.isNotEmpty) {
      setState(() => errors = e);
      _snack('Please check the highlighted details.');
      return;
    }
    setState(() {
      checking = true;
      errors = {};
    });
    try {
      final clean = await checkDetails(_patient());
      // Show the tidied values (e.g. "D02 X285"), so the patient sees what the clinic will see.
      for (final k in ['eircode', 'email']) {
        if (clean[k] is String) _c(k).text = clean[k] as String;
      }
      if (relationship == 'SELF' && remember) {
        await saveDetails({for (final k in rememberedFields) k: '${_patient()[k] ?? ''}'});
      } else if (relationship == 'SELF') {
        await forgetDetails();
      }
      await _loadQuestions();
      _go(Step.questions);
    } on ApiError catch (err) {
      setState(() => errors = err.fields);
      _snack(err.fields.isEmpty ? err.message : 'Please check the highlighted details.');
    } finally {
      if (mounted) setState(() => checking = false);
    }
  }

  // ---------- questions ----------

  PatientContext get ctx => {'sexAtBirth': sex, 'ageYears': age, 'ageBand': ageBand(age)};

  Future<void> _loadQuestions() async {
    if (forms != null || hold == null) return;
    try {
      final q = await getQuestions(hold!.token);
      setState(() {
        forms = q.map(Questionnaire.new).toList();
        formsError = null;
      });
    } on ApiError catch (e) {
      setState(() => formsError = e.message);
    }
  }

  void _setAnswer(String versionId, String key, Object? v) => setState(() {
        final a = answers.putIfAbsent(versionId, () => {});
        if (v == null || isEmptyAnswer(v)) {
          a.remove(key);
        } else {
          a[key] = v;
        }
        qErrors.remove('$versionId.$key');
      });

  void _checkQuestions() {
    final e = <String, String>{};
    for (final f in forms ?? <Questionnaire>[]) {
      final r = checkAnswers(f.sections, answers[f.versionId] ?? {}, ctx);
      r.errors.forEach((k, v) => e['${f.versionId}.$k'] = v);
    }
    setState(() => qErrors = e);
    if (e.isNotEmpty) {
      _snack('${e.length} question${e.length == 1 ? ' needs' : 's need'} an answer.');
      // Take the patient straight to the first unanswered question.
      final first = qKeys[e.keys.first]?.currentContext;
      if (first != null) {
        Scrollable.ensureVisible(first, duration: const Duration(milliseconds: 300), alignment: 0.1);
      }
      return;
    }
    final s = service!;
    final canOnline = _canOnline(s);
    final canClinic = _canClinic(s);
    if (!canOnline && canClinic) pay = 'CLINIC';
    if (canOnline && !canClinic) pay = 'ONLINE';
    _go(Step.review);
  }

  bool _canOnline(Service s) =>
      widget.catalogue.onlinePayments && s.priceCents > 0 && s.paymentMode != 'CLINIC_ONLY' && !medicalCard;
  bool _canClinic(Service s) => s.paymentMode != 'ONLINE_ONLY' || medicalCard || s.priceCents == 0;

  // ---------- submit ----------

  Future<void> _submit() async {
    if (submitting) return;
    if (consents.values.any((v) => !v)) {
      setState(() => submitError = 'Please tick each confirmation above to book.');
      return;
    }
    final h = hold;
    if (h == null) return;
    setState(() {
      submitting = true;
      submitError = null;
    });
    try {
      final clean = <String, Answers>{
        for (final f in forms ?? <Questionnaire>[]) f.versionId: checkAnswers(f.sections, answers[f.versionId] ?? {}, ctx).clean,
      };
      final r = await book(h.token, {
        'relationship': relationship,
        'patient': _patient(),
        'answers': clean,
        'uploadIds': <String>[],
        'consents': {...consents, 'marketing': marketing},
        'paymentChoice': pay,
      });
      final s = service!;
      final slotDay = _slotDay(h.startsAt);
      await addBooking(SavedBooking(
        id: h.token.substring(0, 16),
        serviceName: s.name,
        startsAt: h.startsAt,
        dayLabel: slotDay == null ? '' : dayShort(slotDay.$1),
        timeLabel: slotDay?.$2 ?? '',
        durationMin: s.durationMin,
        doctorName: h.doctorName,
        patientName: '${_c('firstName').text.trim()} ${_c('lastName').text.trim()}',
        price: priceLabel(s.priceCents, s.priceText),
        payAtClinic: pay == 'CLINIC',
        manageUrl: r.confirmed ? r.url : null,
        checkoutUrl: r.confirmed ? null : r.url,
      ));
      HapticFeedback.mediumImpact();
      setState(() => result = r);
      _go(Step.done);
      if (!r.confirmed && mounted) await openUrl(context, r.url);
    } on ApiError catch (e) {
      final patientErr = {
        for (final x in e.fields.entries)
          if (x.key.startsWith('patient.')) x.key.substring(8): x.value,
      };
      if (patientErr.isNotEmpty) {
        setState(() => errors = patientErr);
        _go(Step.details);
        _snack('Please check the highlighted details.');
      } else if (e.code == 'HOLD_EXPIRED' || e.code == 'SLOT_TAKEN') {
        setState(() {
          hold = null;
          timeNotice = e.message;
        });
        _go(Step.time);
        _loadTimes();
      } else {
        setState(() => submitError = e.message);
      }
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  /// (day, "18:15") for a held start, read from the times list the patient chose from.
  (String, String)? _slotDay(String start) {
    for (final e in (avail?.slots ?? <String, List<Slot>>{}).entries) {
      for (final s in e.value) {
        if (s.start == start) return (e.key, s.label);
      }
    }
    return null;
  }

  void _snack(String m) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(m)));

  // ---------- UI ----------

  @override
  Widget build(BuildContext context) {
    final total = widget.initialService == null ? 6 : 5;
    final shown = widget.initialService == null ? step.index + 1 : step.index;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _back();
      },
      child: Scaffold(
        appBar: AppBar(
          leading: IconButton(
            tooltip: step == Step.done ? 'Close' : 'Back',
            icon: Icon(step == Step.done ? Icons.close : Icons.arrow_back),
            onPressed: _back,
          ),
          title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(step == Step.done && result?.confirmed == false ? 'Payment' : _stepTitles[step]!),
            if (step != Step.done)
              Text('Step $shown of $total${service == null ? '' : ' · ${service!.name}'}',
                  style: const TextStyle(fontSize: 12.5, color: Brand.muted, fontWeight: FontWeight.w600)),
          ]),
          actions: [
            if (step != Step.done) IconButton(tooltip: 'Stop booking', icon: const Icon(Icons.close), onPressed: _close),
          ],
          bottom: step == Step.done
              ? null
              : PreferredSize(
                  preferredSize: const Size.fromHeight(4),
                  child: LinearProgressIndicator(
                    value: shown / total,
                    minHeight: 4,
                    color: Brand.red,
                    backgroundColor: Brand.line,
                  ),
                ),
        ),
        body: Column(children: [
          if (hold != null && step.index > Step.time.index && step != Step.done) _holdBar(),
          Expanded(
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 220),
              child: KeyedSubtree(key: ValueKey(step), child: _body()),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _holdBar() {
    final m = left.inMinutes;
    final s = (left.inSeconds % 60).toString().padLeft(2, '0');
    final slot = _slotDay(hold!.startsAt);
    return Container(
      width: double.infinity,
      color: const Color(0xFFEEF2F8),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      child: Row(children: [
        const Icon(Icons.lock_clock_outlined, size: 20, color: Brand.navy),
        const SizedBox(width: 8),
        Expanded(
          child: Text(
            slot == null ? 'Your time is held' : '${dayShort(slot.$1)} at ${slot.$2} is held for you',
            style: const TextStyle(fontWeight: FontWeight.w700, color: Brand.navy),
          ),
        ),
        Semantics(
          label: '$m minutes $s seconds left',
          child: Text('$m:$s',
              style: const TextStyle(
                  fontWeight: FontWeight.w800, color: Brand.navy, fontFeatures: [FontFeature.tabularFigures()])),
        ),
      ]),
    );
  }

  Widget _body() => switch (step) {
        Step.service => _serviceStep(),
        Step.time => _timeStep(),
        Step.who => _whoStep(),
        Step.details => _detailsStep(),
        Step.questions => _questionsStep(),
        Step.review => _reviewStep(),
        Step.done => _doneStep(),
      };

  Widget _bottom(String label, VoidCallback? onPressed, {bool busy = false}) => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 14),
          child: SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: busy ? null : onPressed,
              child: busy
                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : Text(label),
            ),
          ),
        ),
      );

  Widget _serviceStep() => ListView(padding: const EdgeInsets.fromLTRB(20, 12, 20, 24), children: [
        for (final cat in widget.catalogue.categories) ...[
          Padding(padding: const EdgeInsets.fromLTRB(0, 8, 0, 10), child: Eyebrow(cat.name, color: Brand.muted)),
          for (final s in widget.catalogue.services.where((s) => s.category == cat.slug))
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: CardBox(
                onTap: () {
                  setState(() {
                    service = s;
                    avail = null;
                    day = null;
                    forms = null;
                    answers.clear();
                  });
                  _go(Step.time);
                  _loadTimes();
                },
                child: Row(children: [
                  Icon(serviceIcon(s.slug), color: Brand.navy),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                      Text('${priceLabel(s.priceCents, s.priceText)} · ${s.durationMin} min',
                          style: const TextStyle(color: Brand.muted)),
                    ]),
                  ),
                  const Icon(Icons.chevron_right, color: Brand.muted),
                ]),
              ),
            ),
        ],
        const SizedBox(height: 8),
        const EmergencyCard(),
      ]);

  Widget _timeStep() {
    final a = avail;
    final days = a?.days ?? [];
    final slots = day == null ? <Slot>[] : (a?.slots[day] ?? []);
    final any = days.any((d) => (a?.slots[d.date] ?? []).isNotEmpty);
    return RefreshIndicator(
      onRefresh: _loadTimes,
      child: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
        if (timeNotice != null) Padding(padding: const EdgeInsets.fromLTRB(20, 14, 20, 0), child: Notice(timeNotice!, tone: Tone.warn)),
        if (timesError != null)
          Padding(
            padding: const EdgeInsets.all(20),
            child: Notice(timesError!, tone: Tone.danger, action: OutlinedButton(onPressed: _loadTimes, child: const Text('Try again'))),
          ),
        if (loadingTimes && a == null) const Padding(padding: EdgeInsets.all(48), child: LoadingView(label: 'Finding free times…')),
        if (a != null && !any)
          Padding(
            padding: const EdgeInsets.all(20),
            child: Notice(
              'No free times between ${dayShort(from)} and ${dayShort(addDays(from, 30))}.',
              action: OutlinedButton(
                onPressed: () {
                  from = addDays(from, 31);
                  _loadTimes();
                },
                child: const Text('Look further ahead'),
              ),
            ),
          ),
        if (a != null && any) ...[
          const Padding(padding: EdgeInsets.fromLTRB(20, 16, 20, 10), child: Text('Day', style: TextStyle(fontWeight: FontWeight.w800))),
          SizedBox(
            height: 84,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 20),
              children: [
                for (final d in days.where((d) => d.open))
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: _DayChip(
                      date: d.date,
                      count: (a.slots[d.date] ?? []).length,
                      selected: d.date == day,
                      onTap: (a.slots[d.date] ?? []).isEmpty ? null : () => setState(() => day = d.date),
                    ),
                  ),
                if (from != today())
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ActionChip(
                      label: const Text('Earlier'),
                      onPressed: () {
                        from = today();
                        _loadTimes();
                      },
                    ),
                  ),
                ActionChip(
                  label: const Text('Later dates'),
                  onPressed: () {
                    from = addDays(days.last.date, 1);
                    day = null;
                    _loadTimes();
                  },
                ),
              ],
            ),
          ),
          if (day != null) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 10),
              child: Text('${dayLong(day!)} · ${slots.length} time${slots.length == 1 ? '' : 's'}',
                  style: const TextStyle(fontWeight: FontWeight.w800)),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: GridView.count(
                crossAxisCount: 4,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.9,
                children: [
                  for (final s in slots)
                    _TimeButton(
                      label: s.label,
                      selected: hold?.startsAt == s.start,
                      busy: holdingStart == s.start,
                      onTap: holdingStart == null ? () => _pickTime(s) : null,
                    ),
                ],
              ),
            ),
          ],
          const Padding(
            padding: EdgeInsets.fromLTRB(20, 18, 20, 0),
            child: Text('Times are Irish time. When you choose a time we hold it for you while you finish booking.',
                style: TextStyle(color: Brand.muted, fontSize: 13, height: 1.4)),
          ),
        ],
      ]),
    );
  }

  Widget _whoStep() => Column(children: [
        Expanded(
          child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 16), children: [
            _choice('Myself', 'I am the patient', relationship == 'SELF', () async {
              setState(() => relationship = 'SELF');
              await _prefill();
            }),
            const Padding(padding: EdgeInsets.fromLTRB(0, 14, 0, 8), child: Eyebrow('Someone else', color: Brand.muted)),
            for (final e in _relationships.entries)
              _choice(e.value, null, relationship == e.key, () => setState(() => relationship = e.key)),
            const SizedBox(height: 10),
            if (relationship != 'SELF')
              const Notice('On the next step, enter the patient’s own details. We send the confirmation to the email you give.'),
          ]),
        ),
        _bottom('Continue', () => _go(Step.details)),
      ]);

  Widget _choice(String title, String? sub, bool selected, VoidCallback onTap) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Semantics(
          checked: selected,
          inMutuallyExclusiveGroup: true,
          child: CardBox(
            onTap: onTap,
            color: selected ? const Color(0xFFEEF2F8) : null,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(children: [
              Icon(selected ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                  color: selected ? Brand.navy : Brand.muted),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
                  if (sub != null) Text(sub, style: const TextStyle(color: Brand.muted)),
                ]),
              ),
            ]),
          ),
        ),
      );

  Widget _field(String k, String label,
      {TextInputType? type, String? auto, bool optional = false, String? hint, TextCapitalization caps = TextCapitalization.words, Widget? after}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        TextField(
          controller: _c(k),
          keyboardType: type,
          autofillHints: auto == null ? null : [auto],
          textCapitalization: caps,
          autocorrect: type == null,
          inputFormatters: caps == TextCapitalization.characters ? [_UpperCase()] : null,
          textInputAction: TextInputAction.next,
          onChanged: (_) {
            if (errors.containsKey(k)) setState(() => errors.remove(k));
          },
          decoration: InputDecoration(
            labelText: optional ? '$label (optional)' : label,
            helperText: hint,
            helperMaxLines: 2,
            errorText: errors[k],
            errorMaxLines: 2,
          ),
        ),
        ?after,
      ]),
    );
  }

  Widget _detailsStep() {
    final emailFix = suggestEmail(_c('email').text);
    return Column(children: [
      Expanded(
        child: AutofillGroup(
          child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 16), children: [
            if (relationship != 'SELF')
              const Padding(padding: EdgeInsets.only(bottom: 14), child: Notice('Enter the patient’s details.')),
            _field('firstName', 'First name', auto: AutofillHints.givenName),
            _field('lastName', 'Surname', auto: AutofillHints.familyName),
            _dobFields(),
            if (errors['dateOfBirth'] != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 0, 12),
                child: Text(errors['dateOfBirth']!, style: const TextStyle(color: Brand.red, fontSize: 12.5)),
              ),
            const Text('Sex at birth', style: TextStyle(fontWeight: FontWeight.w700)),
            const Text('Some health questions depend on this.', style: TextStyle(color: Brand.muted, fontSize: 13)),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              for (final (v, l) in [('FEMALE', 'Female'), ('MALE', 'Male'), ('INTERSEX', 'Intersex')])
                ChoiceChip(
                  label: Text(l),
                  selected: sex == v,
                  onSelected: (_) => setState(() {
                    sex = v;
                    errors.remove('sexAtBirth');
                    forms = null;
                  }),
                ),
            ]),
            if (errors['sexAtBirth'] != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(errors['sexAtBirth']!, style: const TextStyle(color: Brand.red, fontSize: 12.5)),
              ),
            const SizedBox(height: 18),
            _field('mobile', 'Mobile number',
                type: TextInputType.phone,
                auto: AutofillHints.telephoneNumber,
                hint: 'For appointment questions only',
                caps: TextCapitalization.none),
            _field('email', 'Email address',
                type: TextInputType.emailAddress,
                auto: AutofillHints.email,
                caps: TextCapitalization.none,
                hint: 'Your confirmation and the link to change or cancel go here',
                after: emailFix == null
                    ? null
                    : Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
                          const Text('Did you mean '),
                          TextButton(
                            style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 4), minimumSize: const Size(0, 36)),
                            onPressed: () => setState(() => _c('email').text = emailFix),
                            child: Text(emailFix, style: const TextStyle(fontWeight: FontWeight.w800)),
                          ),
                          const Text('?'),
                        ]),
                      )),
            _field('addressLine1', 'Address line 1', auto: AutofillHints.streetAddressLine1),
            _field('addressLine2', 'Address line 2', auto: AutofillHints.streetAddressLine2, optional: true),
            _field('town', 'Town or city', auto: AutofillHints.addressCity),
            _field('eircode', 'Eircode',
                auto: AutofillHints.postalCode,
                caps: TextCapitalization.characters,
                hint: 'e.g. D02 X285. Find yours free at finder.eircode.ie'),
            const SizedBox(height: 4),
            DropdownButtonFormField<String>(
              initialValue: cover,
              decoration: const InputDecoration(labelText: 'Medical card or insurance'),
              items: [for (final e in _covers.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
              onChanged: (v) => setState(() => cover = v ?? 'NONE'),
            ),
            const SizedBox(height: 14),
            if (cover != 'NONE')
              _field('coverDetails', cover == 'PRIVATE_INSURANCE' ? 'Insurer and policy number' : 'Card number',
                  optional: true, caps: TextCapitalization.none),
            if (medicalCard)
              const Padding(
                padding: EdgeInsets.only(bottom: 14),
                child: Notice('Bring your card to the appointment. You pay at the clinic if a fee applies.'),
              ),
            if (minor) ...[
              const SizedBox(height: 6),
              const Text('Parent or legal guardian', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
              const Text('Needed for patients under 18.', style: TextStyle(color: Brand.muted)),
              const SizedBox(height: 10),
              _field('guardianName', 'Guardian name'),
              _field('guardianRelationship', 'Relationship to patient'),
              _field('guardianPhone', 'Guardian phone', type: TextInputType.phone, caps: TextCapitalization.none),
              _field('guardianEmail', 'Guardian email',
                  type: TextInputType.emailAddress, optional: true, caps: TextCapitalization.none),
            ],
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              value: interpreter,
              onChanged: (v) => setState(() => interpreter = v),
              title: const Text('I need an interpreter'),
            ),
            if (relationship == 'SELF')
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: remember,
                onChanged: (v) => setState(() => remember = v),
                title: const Text('Remember my details on this phone'),
                subtitle: const Text('Name, contact and address only. Health answers are never saved.'),
              ),
          ]),
        ),
      ),
      _bottom('Continue to health questions', _checkDetails, busy: checking),
    ]);
  }

  int? dobMonth;

  void _updateDob() {
    final d = int.tryParse(_c('dobDay').text.trim());
    final y = int.tryParse(_c('dobYear').text.trim());
    final m = dobMonth;
    var next = '';
    if (d != null && m != null && y != null && y >= 1900 && d >= 1 && d <= 31) {
      final date = DateTime.utc(y, m, d);
      // Reject 31 February and the like, and dates in the future.
      if (date.month == m && !date.isAfter(DateTime.now())) next = ymd(date);
    }
    if (next != dob) {
      setState(() {
        dob = next;
        forms = null;
        errors.remove('dateOfBirth');
      });
    }
  }

  /// Day, month and year boxes: quicker than a calendar for a date decades ago.
  Widget _dobFields() {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June', //
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Date of birth', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
            width: 76,
            child: TextField(
              controller: _c('dobDay'),
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(2)],
              decoration: const InputDecoration(labelText: 'Day'),
              onChanged: (_) => _updateDob(),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: DropdownButtonFormField<int>(
              initialValue: dobMonth,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Month'),
              items: [for (var i = 0; i < 12; i++) DropdownMenuItem(value: i + 1, child: Text(monthNames[i]))],
              onChanged: (v) {
                dobMonth = v;
                _updateDob();
              },
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 96,
            child: TextField(
              controller: _c('dobYear'),
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(4)],
              decoration: const InputDecoration(labelText: 'Year'),
              onChanged: (_) => _updateDob(),
            ),
          ),
        ]),
        if (age != null)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text('Age $age', style: const TextStyle(color: Brand.muted, fontSize: 13)),
          ),
      ]),
    );
  }

  Widget _questionsStep() {
    final f = forms;
    if (formsError != null) {
      return Padding(
        padding: const EdgeInsets.all(20),
        child: Notice(formsError!, tone: Tone.danger, action: OutlinedButton(onPressed: _loadQuestions, child: const Text('Try again'))),
      );
    }
    if (f == null) {
      _loadQuestions();
      return const LoadingView(label: 'Loading questions…');
    }
    final children = <Widget>[];
    if (f.isEmpty) {
      children.add(const Notice('No questions for this appointment. The doctor will ask what they need on the day.'));
    }
    for (final form in f) {
      final a = answers[form.versionId] ?? {};
      final vis = visibleKeys(form.sections, a, ctx);
      for (final s in form.sections) {
        final qs = s.questions.where((q) => vis.contains(q.key)).toList();
        if (qs.isEmpty) continue;
        children.add(Padding(
          padding: const EdgeInsets.fromLTRB(0, 10, 0, 4),
          child: Text(s.title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
        ));
        if (s.description.isNotEmpty) {
          children.add(Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(s.description, style: const TextStyle(color: Brand.muted, height: 1.4)),
          ));
        }
        for (final q in qs) {
          children.add(_question(form.versionId, q, a[q.key]));
        }
      }
    }
    return Column(children: [
      Expanded(
        // A plain column (not a lazy list) so "go to the first unanswered question" can reach any question.
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Your answers go only to the doctor and help them prepare. This is not an emergency service.',
                style: TextStyle(color: Brand.muted, height: 1.4)),
            const SizedBox(height: 8),
            ...children,
          ]),
        ),
      ),
      _bottom('Review booking', _checkQuestions),
    ]);
  }

  Widget _question(String vid, Question q, Object? v) {
    final err = qErrors['$vid.${q.key}'];
    final flag = redFlagMatches(q.redFlag, v) ? q.redFlag : null;
    Widget input;
    switch (q.type) {
      case 'TEXT':
      case 'TEXTAREA':
        final ctl = qText.putIfAbsent('$vid.${q.key}', () => TextEditingController(text: v is String ? v : ''));
        input = TextField(
          controller: ctl,
          minLines: q.type == 'TEXTAREA' ? 3 : 1,
          maxLines: q.type == 'TEXTAREA' ? 6 : 1,
          maxLength: q.type == 'TEXTAREA' ? 2000 : 500,
          textCapitalization: TextCapitalization.sentences,
          onChanged: (t) => _setAnswer(vid, q.key, t),
          decoration: const InputDecoration(counterText: ''),
        );
      case 'YESNO':
        input = Wrap(spacing: 8, children: [
          for (final (val, l) in [('yes', 'Yes'), ('no', 'No')])
            ChoiceChip(label: Text(l), selected: v == val, onSelected: (_) => _setAnswer(vid, q.key, val)),
        ]);
      case 'SINGLE':
        input = Column(children: [
          for (final o in q.options) _option(o.label, v == o.value, false, () => _setAnswer(vid, q.key, o.value)),
        ]);
      case 'MULTI':
        final cur = v is List ? v.cast<String>() : <String>[];
        input = Column(children: [
          for (final o in q.options)
            _option(o.label, cur.contains(o.value), true, () {
              List<String> next;
              if (cur.contains(o.value)) {
                next = cur.where((x) => x != o.value).toList();
              } else if (o.exclusive) {
                next = [o.value];
              } else {
                final excl = q.options.where((x) => x.exclusive).map((x) => x.value);
                next = [...cur.where((x) => !excl.contains(x)), o.value];
              }
              _setAnswer(vid, q.key, next);
            }),
        ]);
      case 'SCALE':
        input = Wrap(spacing: 6, runSpacing: 6, children: [
          for (var n = q.min; n <= q.max; n++)
            ChoiceChip(label: Text('$n'), selected: v == n, onSelected: (_) => _setAnswer(vid, q.key, n)),
        ]);
      case 'DATE':
        input = OutlinedButton.icon(
          icon: const Icon(Icons.event),
          label: Text(v is String ? dayLong(v) : 'Choose a date'),
          onPressed: () async {
            final now = DateTime.now();
            final p = await showDatePicker(
              context: context,
              initialDate: v is String ? parseDay(v) : now,
              firstDate: DateTime(1900),
              lastDate: DateTime(now.year + 2),
            );
            if (p != null) _setAnswer(vid, q.key, ymd(p));
          },
        );
      default: // FILE: optional everywhere; uploads stay on the website for now.
        input = const Notice('If you have a letter or result, bring it to your appointment or email it to the clinic.');
    }
    return Padding(
      key: qKeys.putIfAbsent('$vid.${q.key}', GlobalKey.new),
      padding: const EdgeInsets.only(bottom: 18),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text.rich(
          TextSpan(children: [
            TextSpan(text: q.label),
            if (!q.required && q.type != 'FILE')
              const TextSpan(text: ' (optional)', style: TextStyle(color: Brand.muted, fontWeight: FontWeight.w500)),
          ]),
          style: const TextStyle(fontWeight: FontWeight.w700, height: 1.35),
        ),
        if (q.help != null && q.help!.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(q.help!, style: const TextStyle(color: Brand.muted, fontSize: 13, height: 1.35)),
          ),
        const SizedBox(height: 8),
        input,
        if (err != null)
          Padding(padding: const EdgeInsets.only(top: 6), child: Text(err, style: const TextStyle(color: Brand.red, fontSize: 13))),
        if (flag != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Notice(
              flag.message,
              tone: flag.severity == 'emergency' ? Tone.danger : Tone.warn,
              title: flag.severity == 'emergency' ? 'Please get help now' : 'Please speak to a doctor soon',
              action: flag.severity == 'emergency'
                  ? FilledButton.icon(
                      style: FilledButton.styleFrom(backgroundColor: Brand.red),
                      onPressed: () => openUrl(context, 'tel:112'),
                      icon: const Icon(Icons.call),
                      label: const Text('Call 112'),
                    )
                  : null,
            ),
          ),
      ]),
    );
  }

  Widget _option(String label, bool selected, bool multi, VoidCallback onTap) => Semantics(
        checked: selected,
        inMutuallyExclusiveGroup: !multi,
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(
                multi
                    ? (selected ? Icons.check_box : Icons.check_box_outline_blank)
                    : (selected ? Icons.radio_button_checked : Icons.radio_button_unchecked),
                color: selected ? Brand.navy : Brand.muted,
              ),
              const SizedBox(width: 10),
              Expanded(child: Padding(padding: const EdgeInsets.only(top: 2), child: Text(label, style: const TextStyle(height: 1.35)))),
            ]),
          ),
        ),
      );

  Widget _reviewStep() {
    final s = service!;
    final h = hold;
    final slot = h == null ? null : _slotDay(h.startsAt);
    final canOnline = _canOnline(s);
    final canClinic = _canClinic(s);
    final name = '${_c('firstName').text.trim()} ${_c('lastName').text.trim()}';
    final consentText = <String, Widget>{
      'emergency': const Text('I understand this booking service is not for emergencies (call 112 or 999).'),
      'privacy': _linked('I have read the ', 'privacy notice', '/privacy'),
      'terms': _linked('I accept the ', 'booking terms and cancellation policy', '/terms'),
      'comms': const Text('Email me about this appointment (confirmation, reminders, changes).'),
      'health': const Text('I understand my answers go to the doctor to prepare for my visit.'),
    };
    return Column(children: [
      Expanded(
        child: ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 16), children: [
          CardBox(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
              const SizedBox(height: 10),
              _row(Icons.event, slot == null ? 'Held time' : '${dayLong(slot.$1)} at ${slot.$2}'),
              _row(Icons.timer_outlined, '${s.durationMin} minutes'),
              if (h != null && h.doctorName.isNotEmpty) _row(Icons.person_outline, h.doctorName),
              _row(Icons.badge_outlined, name),
              _row(Icons.mail_outline, _c('email').text.trim()),
              _row(Icons.euro, priceLabel(s.priceCents, s.priceText)),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton(onPressed: () => _go(Step.details), child: const Text('Change details')),
              ),
            ]),
          ),
          if (s.priceCents > 0) ...[
            const SizedBox(height: 20),
            const Text('Payment', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
            const SizedBox(height: 8),
            if (canOnline)
              _choice('Pay now online', 'Secure card payment. Your booking is confirmed once paid.', pay == 'ONLINE',
                  () => setState(() => pay = 'ONLINE')),
            if (canClinic)
              _choice('Pay at the clinic', 'Card or cash on the day.', pay == 'CLINIC', () => setState(() => pay = 'CLINIC')),
          ],
          const SizedBox(height: 20),
          const Text('Before you book', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 4),
          for (final e in consentText.entries)
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: consents[e.key],
              onChanged: (v) => setState(() {
                consents[e.key] = v ?? false;
                submitError = null;
              }),
              title: e.value,
            ),
          CheckboxListTile(
            contentPadding: EdgeInsets.zero,
            controlAffinity: ListTileControlAffinity.leading,
            value: marketing,
            onChanged: (v) => setState(() => marketing = v ?? false),
            title: const Text('Send me occasional clinic news (optional).'),
          ),
          if (submitError != null) Padding(padding: const EdgeInsets.only(top: 8), child: Notice(submitError!, tone: Tone.danger)),
        ]),
      ),
      _bottom(
        s.priceCents > 0 && pay == 'ONLINE' ? 'Book and pay ${euro(s.priceCents)}' : 'Book appointment',
        _submit,
        busy: submitting,
      ),
    ]);
  }

  Widget _linked(String before, String link, String path) => Text.rich(TextSpan(children: [
        TextSpan(text: before),
        WidgetSpan(
          alignment: PlaceholderAlignment.baseline,
          baseline: TextBaseline.alphabetic,
          child: GestureDetector(
            onTap: () => openUrl(context, '$site$path'),
            child: Text(link,
                style: const TextStyle(color: Brand.navy, fontWeight: FontWeight.w700, decoration: TextDecoration.underline)),
          ),
        ),
      ]));

  Widget _row(IconData icon, String text) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(children: [
          Icon(icon, size: 18, color: Brand.muted),
          const SizedBox(width: 8),
          Expanded(child: Text(text)),
        ]),
      );

  Widget _doneStep() {
    final r = result!;
    final s = service!;
    final slot = _slotDay(hold!.startsAt);
    return ListView(padding: const EdgeInsets.fromLTRB(24, 32, 24, 24), children: [
      Center(
        child: Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(color: r.confirmed ? const Color(0xFFE7F4EC) : const Color(0xFFFFF4DE), shape: BoxShape.circle),
          child: Icon(r.confirmed ? Icons.check_rounded : Icons.credit_card, size: 44, color: r.confirmed ? Brand.green : Brand.amber),
        ),
      ),
      const SizedBox(height: 18),
      Center(child: Display(r.confirmed ? 'You are booked.' : 'Almost done.', size: 34)),
      const SizedBox(height: 8),
      Text(
        r.confirmed
            ? 'We have emailed your confirmation to ${_c('email').text.trim()}.'
            : 'Complete the payment in your browser to confirm the booking. Your time stays held while you pay.',
        textAlign: TextAlign.center,
        style: const TextStyle(color: Brand.muted, height: 1.45),
      ),
      const SizedBox(height: 22),
      CardBox(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
          const SizedBox(height: 8),
          if (slot != null) _row(Icons.event, '${dayLong(slot.$1)} at ${slot.$2}'),
          if (hold!.doctorName.isNotEmpty) _row(Icons.person_outline, hold!.doctorName),
          _row(Icons.euro, pay == 'CLINIC' ? '${priceLabel(s.priceCents, s.priceText)}, pay at the clinic' : priceLabel(s.priceCents, s.priceText)),
          if (s.preVisit != null) ...[const SizedBox(height: 8), Notice(s.preVisit!, title: 'Before your visit')],
        ]),
      ),
      const SizedBox(height: 20),
      if (!r.confirmed)
        FilledButton(onPressed: () => openUrl(context, r.url), child: const Text('Open payment page'))
      else
        OutlinedButton(onPressed: () => openUrl(context, r.url), child: const Text('Change or cancel')),
      const SizedBox(height: 10),
      FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Done')),
    ]);
  }
}

/// Eircodes are capitals; show them that way as the patient types.
class _UpperCase extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) =>
      newValue.copyWith(text: newValue.text.toUpperCase());
}

class _DayChip extends StatelessWidget {
  const _DayChip({required this.date, required this.count, required this.selected, this.onTap});
  final String date;
  final int count;
  final bool selected;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) {
    final d = parseDay(date);
    final fg = selected ? Colors.white : (onTap == null ? Brand.silver : Brand.ink);
    return Semantics(
      selected: selected,
      button: true,
      label: '${dayLong(date)}, $count free',
      child: Material(
        color: selected ? Brand.navy : Colors.white,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Container(
            width: 64,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: selected ? Brand.navy : Brand.line),
            ),
            child: ExcludeSemantics(
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                Text(weekdaysShort[d.weekday - 1], style: TextStyle(color: fg, fontSize: 12.5, fontWeight: FontWeight.w600)),
                Text('${d.day}', style: TextStyle(color: fg, fontSize: 22, fontWeight: FontWeight.w800)),
                Text(onTap == null ? 'Full' : months[d.month - 1],
                    style: TextStyle(color: selected ? Colors.white70 : Brand.muted, fontSize: 11.5)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class _TimeButton extends StatelessWidget {
  const _TimeButton({required this.label, required this.selected, required this.busy, this.onTap});
  final String label;
  final bool selected, busy;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Material(
        color: selected ? Brand.navy : Colors.white,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Container(
            alignment: Alignment.center,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: selected ? Brand.navy : Brand.line, width: 1.5),
            ),
            child: busy
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Brand.navy))
                : Text(label,
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: selected ? Colors.white : Brand.navy,
                      fontFeatures: const [FontFeature.tabularFigures()],
                    )),
          ),
        ),
      );
}
