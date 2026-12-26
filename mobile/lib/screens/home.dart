import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../format.dart';
import '../store.dart';
import '../ui.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    super.key,
    required this.catalogue,
    required this.bookings,
    required this.onBook,
    required this.onPackage,
    required this.onVisits,
    required this.onServices,
  });
  final Catalogue catalogue;
  final List<SavedBooking> bookings;
  final void Function([String? slug]) onBook;
  final void Function(PackageItem) onPackage;
  final VoidCallback onVisits, onServices;
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  ({String day, Slot slot})? next;
  bool loadingNext = true;

  @override
  void initState() {
    super.initState();
    _loadNext();
  }

  Future<void> _loadNext() async {
    setState(() => loadingNext = true);
    try {
      final a = await getAvailability('gp-consultation', today());
      for (final d in a.days) {
        final s = a.slots[d.date] ?? [];
        if (s.isNotEmpty) {
          next = (day: d.date, slot: s.first);
          break;
        }
      }
    } catch (_) {
      next = null;
    }
    if (mounted) setState(() => loadingNext = false);
  }

  @override
  Widget build(BuildContext context) {
    final cat = widget.catalogue;
    final upcoming = widget.bookings.where((b) => b.upcoming).toList();
    final quick = cat.services.take(4).toList();
    return RefreshIndicator(
      onRefresh: _loadNext,
      color: Brand.navy,
      child: CustomScrollView(slivers: [
        SliverToBoxAdapter(child: _hero(context)),
        if (upcoming.isNotEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
              child: CardBox(
                onTap: widget.onVisits,
                child: Row(children: [
                  Container(
                    width: 52,
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    decoration: BoxDecoration(color: const Color(0xFFEEF2F8), borderRadius: BorderRadius.circular(12)),
                    child: Column(children: [
                      Text(upcoming.first.dayLabel.split(' ').first,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Brand.navy)),
                      Text(upcoming.first.dayLabel.split(' ').elementAtOrNull(1) ?? '',
                          style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: Brand.navy)),
                    ]),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      const Eyebrow('Your next visit', color: Brand.green),
                      const SizedBox(height: 2),
                      Text(upcoming.first.serviceName, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                      Text('${upcoming.first.dayLabel} at ${upcoming.first.timeLabel}',
                          style: const TextStyle(color: Brand.muted)),
                    ]),
                  ),
                  const Icon(Icons.chevron_right, color: Brand.muted),
                ]),
              ),
            ),
          ),
        SliverToBoxAdapter(
          child: SectionTitle('Book an appointment',
              trailing: TextButton(onPressed: widget.onServices, child: const Text('All services'))),
        ),
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          sliver: SliverGrid.count(
            crossAxisCount: 2,
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            childAspectRatio: 1.15,
            children: [
              for (final s in quick)
                CardBox(
                  onTap: () => widget.onBook(s.slug),
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(color: const Color(0xFFEEF2F8), borderRadius: BorderRadius.circular(10)),
                      child: Icon(serviceIcon(s.slug), color: Brand.navy, size: 22),
                    ),
                    const Spacer(),
                    Text(s.name,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, height: 1.2)),
                    const SizedBox(height: 4),
                    Text('${priceLabel(s.priceCents, s.priceText)} · ${s.durationMin} min',
                        style: const TextStyle(color: Brand.muted, fontSize: 13)),
                  ]),
                ),
            ],
          ),
        ),
        if (cat.packages.isNotEmpty) ...[
          const SliverToBoxAdapter(child: SectionTitle('Health checks and packages')),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 178,
              child: ListView.separated(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                scrollDirection: Axis.horizontal,
                itemCount: cat.packages.length,
                separatorBuilder: (_, _) => const SizedBox(width: 12),
                itemBuilder: (context, i) {
                  final p = cat.packages[i];
                  return SizedBox(
                    width: 240,
                    child: CardBox(
                      onTap: () => widget.onPackage(p),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          if (p.tier != null) Pill(p.tier!),
                          if (p.popular) ...[
                            const SizedBox(width: 6),
                            const Pill('Most chosen', color: Brand.red, bg: Color(0xFFFBEAEC)),
                          ],
                        ]),
                        const SizedBox(height: 10),
                        Text(p.name,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                        const SizedBox(height: 4),
                        Text(p.tagline,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Brand.muted, fontSize: 13, height: 1.35)),
                        const Spacer(),
                        Text('${p.price} · ${p.duration}',
                            style: const TextStyle(fontWeight: FontWeight.w700, color: Brand.navy)),
                      ]),
                    ),
                  );
                },
              ),
            ),
          ),
        ],
        const SliverToBoxAdapter(child: SectionTitle('Why patients choose us')),
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          sliver: SliverList.list(children: const [
            _Trust(Icons.verified_user_outlined, 'Doctor-led care', 'You are seen by a doctor, not passed along.'),
            _Trust(Icons.nights_stay_outlined, 'Evening and weekend times', 'Appointments after work and at weekends.'),
            _Trust(Icons.euro_outlined, 'Clear prices, no surprises', 'You see the price before you book.'),
          ]),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
          sliver: SliverList.list(children: [
            const EmergencyCard(),
            const SizedBox(height: 12),
            if (cat.clinic.phones.isNotEmpty)
              OutlinedButton.icon(
                onPressed: () => callClinic(context, cat.clinic.phones.first),
                icon: const Icon(Icons.call_outlined),
                label: Text('Call the clinic · ${cat.clinic.phones.first}'),
              ),
          ]),
        ),
      ]),
    );
  }

  Widget _hero(BuildContext context) => Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Brand.navy, Brand.navyDark],
          ),
          borderRadius: BorderRadius.vertical(bottom: Radius.circular(28)),
        ),
        child: SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Container(
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
                  child: const Icon(Icons.local_hospital, color: Brand.red, size: 20),
                ),
                const SizedBox(width: 10),
                const Text('Royal Medics',
                    style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 17)),
                const Spacer(),
                if (widget.catalogue.demo) const Pill('Demo', color: Colors.white, bg: Color(0x33FFFFFF)),
              ]),
              const SizedBox(height: 26),
              Text(greeting(), style: const TextStyle(color: Brand.silver, fontWeight: FontWeight.w600)),
              const SizedBox(height: 6),
              const Display('See a doctor ', em: 'without the wait.', size: 38, color: Colors.white),
              const SizedBox(height: 20),
              Material(
                color: Colors.white,
                borderRadius: BorderRadius.circular(18),
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: () => widget.onBook('gp-consultation'),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(children: [
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          const Eyebrow('Next free GP appointment', color: Brand.muted),
                          const SizedBox(height: 4),
                          if (loadingNext)
                            const Text('Checking the diary…', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))
                          else if (next == null)
                            const Text('See available times',
                                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800))
                          else
                            Text('${dayRelative(next!.day)} at ${next!.slot.label}',
                                style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: Brand.navy)),
                        ]),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                        decoration: BoxDecoration(color: Brand.red, borderRadius: BorderRadius.circular(99)),
                        child: const Text('Book', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800)),
                      ),
                    ]),
                  ),
                ),
              ),
            ]),
          ),
        ),
      );
}

class _Trust extends StatelessWidget {
  const _Trust(this.icon, this.title, this.text);
  final IconData icon;
  final String title, text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Row(children: [
          Icon(icon, color: Brand.red, size: 26),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
              Text(text, style: const TextStyle(color: Brand.muted)),
            ]),
          ),
        ]),
      );
}
