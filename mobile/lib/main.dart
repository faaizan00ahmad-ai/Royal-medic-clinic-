import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'screens/booking.dart';
import 'screens/clinic.dart';
import 'screens/home.dart';
import 'screens/package_detail.dart';
import 'screens/services.dart';
import 'screens/visits.dart';
import 'store.dart';
import 'ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(statusBarColor: Colors.transparent));
  runApp(const RoyalMedicsApp());
}

/// What every screen reads: the clinic catalogue and the visits booked from this phone.
class AppModel extends ChangeNotifier {
  Catalogue? catalogue;
  bool offline = false;
  Object? error;
  List<SavedBooking> bookings = [];

  Future<void> load() async {
    error = null;
    notifyListeners();
    try {
      final r = await loadCatalogue();
      catalogue = r.data;
      offline = r.offline;
    } catch (e) {
      error = e;
    }
    bookings = await savedBookings();
    notifyListeners();
  }

  Future<void> refreshBookings() async {
    bookings = await savedBookings();
    notifyListeners();
  }
}

final app = AppModel();

class RoyalMedicsApp extends StatelessWidget {
  const RoyalMedicsApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Royal Medics',
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        home: const Shell(),
      );
}

class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> with WidgetsBindingObserver {
  int tab = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    app.load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Prices and opening hours can change while the app sits in the background.
    if (state == AppLifecycleState.resumed && app.catalogue != null) app.load();
  }

  Future<void> startBooking([String? serviceSlug]) async {
    final booked = await Navigator.of(context).push<bool>(MaterialPageRoute(
      fullscreenDialog: true,
      builder: (_) => BookingFlow(catalogue: app.catalogue!, initialService: serviceSlug),
    ));
    await app.refreshBookings();
    if (booked == true && mounted) setState(() => tab = 3);
  }

  void openPackage(PackageItem p) => Navigator.of(context).push(MaterialPageRoute(
        builder: (_) => PackageDetail(pkg: p, catalogue: app.catalogue!),
      ));

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: app,
        builder: (context, _) {
          final cat = app.catalogue;
          if (cat == null) {
            return Scaffold(
              body: app.error == null
                  ? const LoadingView(label: 'Opening Royal Medics…')
                  : Padding(
                      padding: const EdgeInsets.all(24),
                      child: Center(
                        child: Column(mainAxisSize: MainAxisSize.min, children: [
                          const Icon(Icons.wifi_off_rounded, size: 48, color: Brand.navy),
                          const SizedBox(height: 16),
                          const Display('We could not reach the clinic.', size: 28),
                          const SizedBox(height: 10),
                          Text('${app.error}', textAlign: TextAlign.center, style: const TextStyle(color: Brand.muted)),
                          const SizedBox(height: 20),
                          FilledButton(onPressed: app.load, child: const Text('Try again')),
                        ]),
                      ),
                    ),
            );
          }
          final pages = [
            HomeScreen(
              catalogue: cat,
              bookings: app.bookings,
              onBook: startBooking,
              onPackage: openPackage,
              onVisits: () => setState(() => tab = 3),
              onServices: () => setState(() => tab = 1),
            ),
            ServicesScreen(catalogue: cat, onBook: startBooking, onPackage: openPackage),
            const SizedBox.shrink(),
            VisitsScreen(bookings: app.bookings, onBook: startBooking, onChanged: app.refreshBookings),
            ClinicScreen(catalogue: cat),
          ];
          return PopScope(
            canPop: tab == 0,
            onPopInvokedWithResult: (didPop, _) {
              if (!didPop) setState(() => tab = 0);
            },
            child: Scaffold(
              body: Column(children: [
                if (app.offline)
                  Material(
                    color: Brand.amber,
                    child: SafeArea(
                      bottom: false,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                        child: Row(children: [
                          const Icon(Icons.cloud_off, color: Colors.white, size: 18),
                          const SizedBox(width: 8),
                          const Expanded(
                            child: Text('Offline: showing saved prices and times.',
                                style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600)),
                          ),
                          TextButton(
                            onPressed: app.load,
                            style: TextButton.styleFrom(foregroundColor: Colors.white),
                            child: const Text('Retry'),
                          ),
                        ]),
                      ),
                    ),
                  ),
                Expanded(child: IndexedStack(index: tab, children: pages)),
              ]),
              bottomNavigationBar: NavigationBar(
                selectedIndex: tab,
                backgroundColor: Colors.white,
                indicatorColor: const Color(0xFFE3E9F3),
                onDestinationSelected: (i) {
                  if (i == 2) {
                    startBooking();
                  } else {
                    setState(() => tab = i);
                  }
                },
                destinations: [
                  const NavigationDestination(
                      icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
                  const NavigationDestination(
                      icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view), label: 'Services'),
                  NavigationDestination(
                    icon: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: const BoxDecoration(color: Brand.red, shape: BoxShape.circle),
                      child: const Icon(Icons.add, color: Colors.white),
                    ),
                    label: 'Book',
                  ),
                  NavigationDestination(
                    icon: Badge(
                      isLabelVisible: app.bookings.any((b) => b.upcoming),
                      backgroundColor: Brand.red,
                      label: Text('${app.bookings.where((b) => b.upcoming).length}'),
                      child: const Icon(Icons.event_note_outlined),
                    ),
                    selectedIcon: const Icon(Icons.event_note),
                    label: 'My visits',
                  ),
                  const NavigationDestination(
                      icon: Icon(Icons.local_hospital_outlined),
                      selectedIcon: Icon(Icons.local_hospital),
                      label: 'Clinic'),
                ],
              ),
            ),
          );
        },
      );
}
