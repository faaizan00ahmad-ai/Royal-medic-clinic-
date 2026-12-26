import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../format.dart';
import '../ui.dart';

class ServicesScreen extends StatefulWidget {
  const ServicesScreen({super.key, required this.catalogue, required this.onBook, required this.onPackage});
  final Catalogue catalogue;
  final void Function([String? slug]) onBook;
  final void Function(PackageItem) onPackage;
  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  bool packages = false;
  String query = '';
  String? filter; // category slug or package group key
  final search = TextEditingController();

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  bool _match(String s) => s.toLowerCase().contains(query.trim().toLowerCase());

  @override
  Widget build(BuildContext context) {
    final cat = widget.catalogue;
    final services = cat.services
        .where((s) => (filter == null || s.category == filter) && (_match(s.name) || _match(s.summary)))
        .toList();
    final pkgs = cat.packages
        .where((p) => (filter == null || p.group == filter) && (_match(p.name) || _match(p.summary)))
        .toList();
    final chips = packages
        ? [for (final g in cat.packageGroups) (g.key, g.name)]
        : [for (final c in cat.categories) (c.slug, c.name)];
    final count = packages ? pkgs.length : services.length;
    return Scaffold(
      appBar: AppBar(title: const Text('Services')),
      body: ListView(padding: const EdgeInsets.only(bottom: 24), children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
          child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('Book online'), icon: Icon(Icons.event_available_outlined)),
              ButtonSegment(value: true, label: Text('Packages'), icon: Icon(Icons.inventory_2_outlined)),
            ],
            selected: {packages},
            showSelectedIcon: false,
            onSelectionChanged: (v) => setState(() {
              packages = v.first;
              filter = null;
            }),
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: TextField(
            controller: search,
            onChanged: (v) => setState(() => query = v),
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: packages ? 'Search packages' : 'Search services',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: query.isEmpty
                  ? null
                  : IconButton(
                      tooltip: 'Clear search',
                      icon: const Icon(Icons.close),
                      onPressed: () => setState(() {
                        search.clear();
                        query = '';
                      }),
                    ),
            ),
          ),
        ),
        SizedBox(
          height: 56,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 6),
            scrollDirection: Axis.horizontal,
            children: [
              ChoiceChip(label: const Text('All'), selected: filter == null, onSelected: (_) => setState(() => filter = null)),
              for (final (key, name) in chips) ...[
                const SizedBox(width: 8),
                ChoiceChip(label: Text(name), selected: filter == key, onSelected: (_) => setState(() => filter = key)),
              ],
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
          child: Text('$count ${packages ? 'package' : 'service'}${count == 1 ? '' : 's'}',
              style: const TextStyle(color: Brand.muted, fontWeight: FontWeight.w600)),
        ),
        if (count == 0)
          Padding(
            padding: const EdgeInsets.all(20),
            child: Notice('Nothing matches “$query”. Try another word, or call the clinic and we will help.'),
          ),
        if (!packages)
          for (final s in services)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
              child: CardBox(
                onTap: () => _showService(context, s),
                child: Row(children: [
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(color: const Color(0xFFEEF2F8), borderRadius: BorderRadius.circular(12)),
                    child: Icon(serviceIcon(s.slug), color: Brand.navy),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(s.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                      const SizedBox(height: 2),
                      Text(s.summary,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Brand.muted, height: 1.35)),
                      const SizedBox(height: 6),
                      Text('${priceLabel(s.priceCents, s.priceText)} · ${s.durationMin} min',
                          style: const TextStyle(fontWeight: FontWeight.w700, color: Brand.navy)),
                    ]),
                  ),
                  const Icon(Icons.chevron_right, color: Brand.muted),
                ]),
              ),
            )
        else
          for (final p in pkgs)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
              child: CardBox(
                onTap: () => widget.onPackage(p),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Text(p.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
                    if (p.popular) const Pill('Most chosen', color: Brand.red, bg: Color(0xFFFBEAEC)),
                  ]),
                  const SizedBox(height: 4),
                  Text(p.summary, style: const TextStyle(color: Brand.muted, height: 1.35)),
                  const SizedBox(height: 8),
                  Text('${p.price} · ${p.duration}', style: const TextStyle(fontWeight: FontWeight.w700, color: Brand.navy)),
                ]),
              ),
            ),
      ]),
    );
  }

  void _showService(BuildContext context, Service s) => showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        backgroundColor: Colors.white,
        builder: (ctx) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Display(s.name, size: 30),
              const SizedBox(height: 8),
              Text(s.summary, style: const TextStyle(color: Brand.muted, height: 1.45)),
              const SizedBox(height: 14),
              Wrap(spacing: 8, runSpacing: 8, children: [
                Pill(priceLabel(s.priceCents, s.priceText)),
                Pill('${s.durationMin} minutes'),
                Pill(switch (s.paymentMode) {
                  'ONLINE_ONLY' => 'Pay online',
                  'CLINIC_ONLY' => 'Pay at the clinic',
                  _ => 'Pay online or at the clinic',
                }),
              ]),
              const SizedBox(height: 14),
              for (final h in s.highlights)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Icon(Icons.check, color: Brand.green, size: 20),
                    const SizedBox(width: 8),
                    Expanded(child: Text(h, style: const TextStyle(height: 1.35))),
                  ]),
                ),
              if (s.eligibilityNote != null) ...[const SizedBox(height: 8), Notice(s.eligibilityNote!)],
              if (s.preVisit != null) ...[const SizedBox(height: 8), Notice(s.preVisit!, title: 'Before your visit')],
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    widget.onBook(s.slug);
                  },
                  child: const Text('Choose a time'),
                ),
              ),
            ]),
          ),
        ),
      );
}
