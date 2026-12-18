/**
 * Learning mode content.
 *
 * Every lesson is a guided sequence (the steps) followed by a short practical
 * assessment (the quiz). Nothing here touches the build: the page reads this
 * list, records progress locally and shows the result. Keeping the content in
 * one file means new lessons need no code changes.
 *
 * Shape of a lesson:
 *   id        unique key, also the storage key for progress
 *   order     position in the course (1 = first)
 *   title     short name shown in the list
 *   blurb     one line explaining what you will be able to do afterwards
 *   minutes   rough reading/practice time, for the "about N min" label
 *   icon      icon name from js/ui/icons.js
 *   partIds   real catalogue ids shown beside the lesson (missing ones are skipped)
 *   steps     [{ title, text }] the tutorial itself
 *   quiz      [{ q, options: [...], answer, why }] the practical assessment
 */

export const LESSONS = [
  {
    id: 'parts',
    order: 1,
    title: 'Know every part',
    blurb: 'Name the nine parts of a PC and what each one actually does.',
    minutes: 6,
    xp: 120,
    icon: 'cube',
    partIds: ['case-lianli-o11-evo', 'cpu-i5-12400f'],
    steps: [
      {
        title: 'The case holds everything',
        text: 'A case (also called a chassis) is the metal box. It decides what fits: how long a graphics card can be and how tall the CPU cooler can stand. A small case looks tidy but rejects big parts.',
      },
      {
        title: 'The motherboard is the city map',
        text: 'Every part plugs into the board. Its socket decides which CPU you can buy, its memory slots decide DDR4 or DDR5, and its form factor (ATX, micro-ATX, mini-ITX) decides which cases it fits.',
      },
      {
        title: 'The CPU is the brain',
        text: 'The processor does the thinking. Two numbers matter most: the socket (AM5, LGA1700 and so on) and the core count. The socket must match the board exactly — there is no adapter.',
      },
      {
        title: 'Memory and storage are different jobs',
        text: 'RAM is the desk you work on: fast, and wiped when the PC turns off. Storage is the filing cabinet: slower, and it keeps your files. You want enough RAM to hold your work and enough storage to keep it.',
      },
      {
        title: 'The graphics card draws the picture',
        text: 'A GPU is its own small computer with its own memory (VRAM). Games lean on it hardest, so a gaming PC spends the biggest slice of the budget here. Check its length against the case before you buy.',
      },
      {
        title: 'Power, cooling and drives finish the build',
        text: 'The power supply turns wall power into what the parts need. The cooler stops the CPU cooking itself. The drive (M.2 or SATA) stores the operating system. Missing any one of these means no boot.',
      },
    ],
    quiz: [
      {
        q: 'Which two parts must share the exact same socket?',
        options: ['CPU and graphics card', 'CPU and motherboard', 'Memory and storage', 'Case and power supply'],
        answer: 1,
        why: 'The CPU drops into the motherboard socket. AM5 chips only fit AM5 boards, LGA1700 only LGA1700 boards.',
      },
      {
        q: 'A game stutters at high settings. Which part is doing most of the drawing work?',
        options: ['The power supply', 'The storage drive', 'The graphics card', 'The case fans'],
        answer: 2,
        why: 'The graphics card renders each frame. Storage only loads the game; the PSU only feeds power.',
      },
      {
        q: 'What happens to the contents of RAM when you switch the PC off?',
        options: ['They are saved to the disk', 'They are erased', 'They move to the graphics card', 'They stay until you delete them'],
        answer: 1,
        why: 'RAM is temporary working space. Anything you want to keep must be saved to storage.',
      },
    ],
  },
  {
    id: 'cpu',
    order: 2,
    title: 'Seat the CPU',
    blurb: 'Install a processor without bending a single pin.',
    minutes: 5,
    xp: 90,
    icon: 'cpu',
    partIds: ['cpu-r7-9800x3d'],
    steps: [
      {
        title: 'Open the socket first',
        text: 'Lift the metal lever and swing the load plate back. On AM5 the lever lifts straight up; on Intel boards the plate hinges open. Never press a CPU in by force — it should drop in with no resistance.',
      },
      {
        title: 'Find the alignment marks',
        text: 'Every socket has a triangle in one corner, and every CPU has a matching triangle. Line them up. AMD chips also have a notched edge that only fits one way; Intel chips have two small notches on the sides.',
      },
      {
        title: 'Lower it flat, do not slide it',
        text: 'Hold the chip by its edges, keep it level, and lower it straight down. Do not touch the pins or the pads underneath — a finger grease smudge is enough to cause a bad contact.',
      },
      {
        title: 'Close the lever with light pressure',
        text: 'The lever should feel firm but never requiring your body weight. If it feels wrong, stop: the chip is probably not seated. A bent socket pin is not covered by warranty.',
      },
    ],
    quiz: [
      {
        q: 'What tells you which way a CPU goes into the socket?',
        options: ['The colour of the chip', 'A triangle mark and the notches', 'The number of cores', 'The cooler mounting holes'],
        answer: 1,
        why: 'The corner triangle and the edge notches only line up one way. Forcing any other orientation bends pins.',
      },
      {
        q: 'The lever feels like it needs real force to close. What should you do?',
        options: ['Push harder to close it', 'Stop and check the CPU is seated', 'Remove the lever', 'Add thermal paste first'],
        answer: 1,
        why: 'A correct seat closes with light pressure. Heavy force is a warning that the chip is crooked or the wrong way round.',
      },
    ],
  },
  {
    id: 'paste',
    order: 3,
    title: 'Thermal paste and the cooler',
    blurb: 'Apply paste and mount a cooler so the CPU stays cool.',
    minutes: 6,
    xp: 90,
    icon: 'cooler',
    partIds: ['cooler-noctua-nhd15'],
    steps: [
      {
        title: 'Paste fills the tiny gaps',
        text: 'Metal looks flat but is not. Paste fills the microscopic pits between the CPU and the cooler base so heat can pass through. Without it the CPU overheats in minutes.',
      },
      {
        title: 'One pea-sized dot is enough',
        text: 'Put a single dot about the size of a grain of rice in the middle of the CPU. Mounting pressure spreads it. More paste is not better — a thick layer insulates instead of conducting.',
      },
      {
        title: 'Tighten the cooler in a cross pattern',
        text: 'Fit the cooler straight down, then tighten screws diagonally (top-left, bottom-right, top-right, bottom-left) a little at a time. Even pressure gives an even paste spread and a level cold plate.',
      },
      {
        title: 'Point the fan at the back',
        text: 'On a tower cooler the fan should push air towards the rear exhaust. Fit it backwards and you fight the exhaust fan instead of helping it.',
      },
      {
        title: 'Plug the fan header in',
        text: 'The cooler fan plugs into CPU_FAN on the board, not a case-fan header. Many boards refuse to POST with an empty CPU fan header.',
      },
    ],
    quiz: [
      {
        q: 'How much thermal paste should you apply?',
        options: ['A pea-sized dot', 'A thick full layer', 'None, the cooler is flat', 'One dot per core'],
        answer: 0,
        why: 'Mounting pressure spreads a small dot across the whole chip. Excess paste thickens the layer and makes heat transfer worse.',
      },
      {
        q: 'Which header does the CPU cooler fan plug into?',
        options: ['SATA_PWR', 'CPU_FAN', 'USB', 'CHA_FAN 3'],
        answer: 1,
        why: 'CPU_FAN tells the board the cooler is present and lets it control the speed. Case fans go to CHA_FAN headers.',
      },
    ],
  },
  {
    id: 'memory',
    order: 4,
    title: 'Memory and storage',
    blurb: 'Click RAM into its slots and mount an NVMe drive correctly.',
    minutes: 5,
    xp: 90,
    icon: 'ram',
    partIds: ['ram-tridentz-rgb-32-3600'],
    steps: [
      {
        title: 'Open the latches',
        text: 'Push the plastic clips at the ends of the memory slots outward. On boards with a one-sided latch, only the latch on the far side opens.',
      },
      {
        title: 'Use the right slots for two sticks',
        text: 'With two sticks on a four-slot board, fit them in slots A2 and B2 (usually the second and fourth from the CPU). That is the pair the board is wired for and the only way to get dual-channel speed.',
      },
      {
        title: 'Push until both clips click',
        text: 'Line the notch in the stick up with the key in the slot, then press straight down with even thumb pressure on both ends. The clips should snap shut on their own. A half-seated stick gives boot errors or no picture.',
      },
      {
        title: 'M.2 drives go in at an angle',
        text: 'Slide the NVMe drive into its slot at about 30 degrees, then press the far end down flat and screw it to the standoff. Forgetting the screw lets the drive lift and drop out of the slot.',
      },
      {
        title: 'SATA drives need two cables',
        text: 'A 2.5-inch SSD or hard drive needs a SATA data cable to the board and a SATA power cable from the power supply. Missing either one means the drive never appears.',
      },
    ],
    quiz: [
      {
        q: 'Two memory sticks on a four-slot board: which slots?',
        options: ['The two nearest the CPU', 'The two farthest from the CPU', 'Slots A2 and B2 (second and fourth)', 'Any two — it does not matter'],
        answer: 2,
        why: 'A2 and B2 are the pair wired for dual channel. Other pairs work but run in single channel, which costs real performance.',
      },
      {
        q: 'How does an M.2 NVMe drive go into its slot?',
        options: ['Straight down like a battery', 'At an angle, then press flat and screw it down', 'Sideways then twist', 'Only after the GPU is removed'],
        answer: 1,
        why: 'The connector is angled. Slide in at roughly 30 degrees, press the far end down and secure it with the standoff screw.',
      },
    ],
  },
  {
    id: 'mounting',
    order: 5,
    title: 'Mount the board and wire power',
    blurb: 'Fit the board on its standoffs and connect the cables that matter.',
    minutes: 7,
    xp: 90,
    icon: 'motherboard',
    partIds: ['mb-msi-b650-tomahawk'],
    steps: [
      {
        title: 'Standoffs before the board',
        text: 'Screw the brass standoffs into the case holes that match your board size, then place the I/O shield (if your board does not have a built-in one). The board screws into the standoffs, never straight onto the metal tray.',
      },
      {
        title: 'Check the case cable labels',
        text: 'The thin front-panel wires are the fiddly ones: power switch, reset, power LED and HDD LED. The board manual gives the pin layout; the labels are printed on the plugs.',
      },
      {
        title: '24-pin first, then CPU power',
        text: 'The wide 24-pin ATX plug powers the board. The 8-pin (sometimes 4+4) CPU plug feeds the processor and must be connected — a PC with the 24-pin only will not POST.',
      },
      {
        title: 'GPU power comes from the PSU',
        text: 'A card with 8-pin sockets needs PCIe cables, or a single 12V-2x6 cable on the newest cards. Use the cables that came with the power supply, not adapters from another unit.',
      },
      {
        title: 'Tidy the cables before closing',
        text: 'Route the fat cables behind the board tray and use the velcro straps. Cables pressing on a fan or pulled across the CPU cooler are a common cause of noise and heat.',
      },
    ],
    quiz: [
      {
        q: 'What must go between the board and the metal case tray?',
        options: ['Thermal paste', 'Brass standoffs', 'A second layer of tape', 'Nothing'],
        answer: 1,
        why: 'Standoffs hold the board off the tray. Screwing it down directly can short the board against the metal and kill it.',
      },
      {
        q: 'The PC powers on for a second and dies, fans twitch. Most likely cause?',
        options: ['The GPU is too fast', 'The 8-pin CPU power is not connected', 'The case fans are missing', 'The drive is full'],
        answer: 1,
        why: 'A board with 24-pin power but no CPU power tries to start and shuts off immediately. It is the classic forgot-the-EPS symptom.',
      },
    ],
  },
  {
    id: 'diagnose',
    order: 6,
    title: 'Troubleshoot: no display',
    blurb: 'Work through a dead monitor like a technician, in the right order.',
    minutes: 8,
    xp: 120,
    icon: 'wrench',
    partIds: ['gpu-rtx-4070-super'],
    steps: [
      {
        title: 'Start with the cheapest checks',
        text: 'Is the monitor on the right input? Is the video cable plugged into the graphics card, not the board? On a PC with a graphics card, the board video ports are usually disabled.',
      },
      {
        title: 'Listen for the beep or read the LEDs',
        text: 'A single short beep means POST passed. Repeated beeps, or a light stuck on the DRAM or VGA LED on the board, point at the part that failed.',
      },
      {
        title: 'Reseat before replacing',
        text: 'Most no-display faults are a loose part. Power off, unplug the wall, then reseat the graphics card and the memory until the clips click. Half of all repairs end here.',
      },
      {
        title: 'Strip it down to the minimum',
        text: 'If it still shows nothing, remove everything except CPU, cooler, one memory stick and the power cables. A board that POSTs bare has a part problem, not a board problem.',
      },
      {
        title: 'Swap one part at a time',
        text: 'Test with a known-good stick of memory, then a known-good card. Change one part per test and note the result — swapping several at once hides which one was guilty.',
      },
    ],
    quiz: [
      {
        q: 'A new PC has no picture. Where do you plug the HDMI cable?',
        options: ['The motherboard video port', 'The graphics card port', 'Either one', 'The power supply'],
        answer: 1,
        why: 'With a graphics card fitted, the board ports are normally disabled. Cable goes into the card.',
      },
      {
        q: 'The board has a light stuck on VGA after power on. What failed?',
        options: ['Storage', 'Memory', 'The graphics card or its seating', 'The fans'],
        answer: 2,
        why: 'A VGA LED means the graphics step failed. Usually the card is not fully seated or its power cable is missing.',
      },
      {
        q: 'Why test one part at a time when swapping pieces?',
        options: ['It looks tidier', 'So you know which part caused the change', 'To save electricity', 'Because the board allows only one'],
        answer: 1,
        why: 'Swapping several parts at once means you cannot tell which one fixed the fault — or which one caused it.',
      },
    ],
  },
  {
    id: 'airflow',
    order: 7,
    title: 'Airflow: pressure and direction',
    blurb: 'Which way every fan should blow, and why two intake fans beat one exhaust.',
    minutes: 5,
    xp: 120,
    icon: 'fan',
    partIds: ['fans-arctic-p12-3', 'case-corsair-4000d'],
    steps: [
      {
        title: 'Fans have a front and a back',
        text: 'Every fan blows air out of the side with the label sticker, through the side with the frame struts. The arrow moulded on the frame points the way the air travels. Fit a fan backwards and it fights the rest of the case.',
      },
      {
        title: 'Push air in at the front',
        text: 'Front and bottom fans are intakes: they pull cool room air in through the dust filter. Rear and top fans are exhausts: they push warm air out. That gives one steady direction of travel, front to back.',
      },
      {
        title: 'More in than out is cleaner',
        text: 'Slightly more intake than exhaust keeps the inside at positive pressure, so air leaks out of the gaps and dust stays in the filters instead of creeping in through every seam. That is why filters sit on the intake side.',
      },
      {
        title: 'Where the graphics card fits in',
        text: 'The card has its own fans and blows hot air sideways, straight into the side glass. A front lower intake feeds it cool air. A small case with no lower intake lets the card suck its own hot air back in.',
      },
      {
        title: 'Sound is airflow, not spin',
        text: 'Noise comes from air moving through grilles and tight mesh, not from the blades. A big fan turning slowly moves the same air as a small fast one with much less whistle. That is why cases with wide mesh and 140 mm mounts are quieter.',
      },
      {
        title: 'Check your own build',
        text: 'In the 3D view, look at the front panel: the intake fans face the glass, the rear fan faces the back wall. If a fan shows the frame struts towards the camera at the front, it has been fitted the wrong way round.',
      },
    ],
    quiz: [
      {
        q: 'Which fans should be mounted as intakes?',
        options: ['Rear and top', 'Front and bottom', 'Rear and bottom', 'Only the CPU fan'],
        answer: 1,
        why: 'Cool air comes in low and at the front, warm air leaves high and at the back.',
      },
      {
        q: 'Why is slightly more intake than exhaust useful?',
        options: ['It makes the fans spin faster', 'It keeps dust in the filters', 'It reduces memory use', 'It raises the power supply wattage'],
        answer: 1,
        why: 'Positive pressure pushes air out through the gaps, so dust enters through the filters instead of the seams.',
      },
      {
        q: 'A fan is loud. What is the usual cause?',
        options: ['Too many RGB lights', 'Air rushing through a tight grille', 'A slow-spinning large fan', 'Too much thermal paste'],
        answer: 1,
        why: 'Air through mesh and slots whistles. A larger fan turning slower moves the same air more quietly.',
      },
    ],
  },
  {
    id: 'undervolt',
    order: 8,
    title: 'Undervolting: cool it without slowing it',
    blurb: 'Lower voltage, same clocks, less heat and less noise. The free performance trick.',
    minutes: 6,
    xp: 120,
    icon: 'bolt',
    partIds: ['cpu-r7-7800x3d', 'cooler-thermalright-pa120'],
    steps: [
      {
        title: 'Every chip has margin',
        text: 'Chips are made in batches, and the factory voltage has to work for the worst chip in the batch. A good chip can run its rated clocks on noticeably less voltage, and voltage is what turns into heat.',
      },
      {
        title: 'Heat follows voltage, not just power',
        text: 'Power rises roughly with the square of voltage. Drop the voltage by ten percent and the chip draws about twenty percent less at the same clocks. That is the whole trick: cooler and quieter without losing speed.',
      },
      {
        title: 'Undervolt, do not underclock',
        text: 'An undervolt lowers the voltage and leaves the clock targets alone. An underclock lowers the speed as well. Start with the voltage: you keep the frames and lose the fan noise.',
      },
      {
        title: 'Find the floor slowly',
        text: 'Lower the voltage in small steps and test each one under a heavy load. When the PC crashes, restarts or shows artefacts, you went one step too far: go back up and leave a safety margin.',
      },
      {
        title: 'Test for stability, not for boot',
        text: 'A boot proves almost nothing. Run a long stress test and a real game for at least half an hour. Instability from too low a voltage usually shows up as a random restart, not an error message.',
      },
      {
        title: 'What it changes here',
        text: 'In this simulator the cooler does the cooling. An undervolt is not simulated, but the principle is what the temperature model assumes: less voltage, less heat, the same frames with a slower fan.',
      },
    ],
    quiz: [
      {
        q: 'Undervolting mainly reduces which of these?',
        options: ['The clock speed', 'The heat produced', 'The memory capacity', 'The storage speed'],
        answer: 1,
        why: 'Lower voltage means less power at the same clocks, and power turns into heat.',
      },
      {
        q: 'What is the sign that you lowered the voltage too far?',
        options: ['The fans speed up', 'A crash or restart under load', 'The screen gets brighter', 'The drive fills up'],
        answer: 1,
        why: 'Too little voltage makes the chip unstable, which shows as a crash or a restart, usually under load.',
      },
      {
        q: 'How should you test a new voltage setting?',
        options: ['One quick boot is enough', 'Long stress test plus a real game', 'Only check the temperature', 'Ask a friend to try it'],
        answer: 1,
        why: 'Boot proves little. Stability needs sustained load, where marginal voltage actually fails.',
      },
    ],
  },
  {
    id: 'bios-update',
    order: 9,
    title: 'BIOS: what it does and when to update',
    blurb: 'The firmware that starts the board, and the one case where updating it is required.',
    minutes: 5,
    xp: 90,
    icon: 'panel',
    partIds: ['mb-msi-b650-tomahawk', 'cpu-r7-7800x3d'],
    steps: [
      {
        title: 'It runs before anything else',
        text: 'The BIOS is the firmware soldered to the board. It wakes the memory, finds the drives and hands control to the operating system. Without it the CPU sits waiting and nothing appears on screen.',
      },
      {
        title: 'It knows which CPUs it can start',
        text: 'A board is built for a family of chips, and a newer chip sometimes arrives after the board was manufactured. Then the board needs a newer BIOS to recognise it at all. That is the one unavoidable reason to update.',
      },
      {
        title: 'Most updates are not worth it',
        text: 'An update you do not need carries risk: a power cut halfway through can leave the board unusable. Update when a CPU is unsupported or a fix matters to you. Otherwise leave a working BIOS alone.',
      },
      {
        title: 'How to do it safely',
        text: 'Download the file from the board maker only, put it on a small USB stick formatted as FAT32, and use the board menu tool to read it. Never power off during the flash, and never use a file from anywhere but the maker.',
      },
      {
        title: 'The recovery feature',
        text: 'Many boards have a button that flashes the BIOS from a USB stick without a CPU fitted, usually called BIOS Flashback or Q-Flash Plus. It is what saves you when a new chip will not start at all.',
      },
      {
        title: 'Where you have already seen it',
        text: 'The Boot page in this app runs the same order: firmware, then memory, then drives, then the operating system. A failed check there is the same idea as a board that cannot recognise its CPU.',
      },
    ],
    quiz: [
      {
        q: 'When is a BIOS update genuinely needed?',
        options: ['Every six months', 'When the board does not recognise a newer CPU', 'When the graphics card is replaced', 'When more storage is added'],
        answer: 1,
        why: 'A board made before the chip existed needs a newer BIOS to start it. Otherwise updates carry risk for little gain.',
      },
      {
        q: 'What can ruin a board during an update?',
        options: ['Using a USB stick', 'Losing power while it flashes', 'Opening the case', 'Fitting a fan'],
        answer: 1,
        why: 'A half-written firmware leaves the board unable to start, which is why many have a recovery button.',
      },
    ],
  },
  {
    id: 'psu-sizing',
    order: 10,
    title: 'Size the power supply',
    blurb: 'Work out the wattage a build needs and read an 80 PLUS rating honestly.',
    minutes: 6,
    xp: 120,
    icon: 'psu',
    partIds: ['psu-corsair-rm850e', 'psu-seasonic-gx650'],
    steps: [
      {
        title: 'Add up what the parts draw',
        text: 'Every part has a power figure in watts. The ones that matter are the graphics card, then the processor, then everything else: drives, fans, memory and board usually add under a hundred watts together. A mid-range card and a six-core chip land near 400 watts.',
      },
      {
        title: 'Leave headroom, do not double it',
        text: 'A supply runs most efficiently and quietest in the middle of its range. Add about a third on top of your total: a 400-watt build is comfortable on a 550 to 650-watt unit. A supply twice the size is not safer, it is just heavier and pricier.',
      },
      {
        title: 'Watch the short, sharp spikes',
        text: 'Modern graphics cards pull brief spikes far above their average. A supply that is barely big enough trips its own protection and the PC restarts under load, often exactly when a game reaches a heavy scene.',
      },
      {
        title: 'Read the 80 PLUS badge properly',
        text: 'Bronze, Gold and Platinum describe efficiency, meaning how much wall power is wasted as heat. They say nothing about build quality or whether the unit can deliver its label. A Gold unit from an unknown brand is not better than a Bronze from a known one.',
      },
      {
        title: 'Check the connectors before the wattage',
        text: 'A card needing two eight-pin connectors will not run from a unit that has one. Count the connectors your card and board need, and prefer a unit with a native cable rather than a splitter.',
      },
      {
        title: 'What the app checks for you',
        text: 'The performance page estimates a peak draw for the whole build and flags a supply that is too small. The number it reports is the average, so treat it as a floor rather than a target.',
      },
    ],
    quiz: [
      {
        q: 'A build draws about 400 watts at peak. Which supply fits best?',
        options: ['350 W', '550–650 W', '1,200 W', 'As small as possible'],
        answer: 1,
        why: 'A third of headroom covers the spikes and keeps the unit in its efficient middle. Too small restarts under load; far too large costs more for nothing.',
      },
      {
        q: 'An 80 PLUS Gold badge tells you what?',
        options: ['The unit is high quality', 'How efficiently it converts wall power', 'The exact wattage it delivers', 'How long the warranty lasts'],
        answer: 1,
        why: 'The badge measures efficiency only. Build quality and whether the label is honest are separate questions.',
      },
      {
        q: 'A new card needs two eight-pin connectors and your supply has one. What now?',
        options: ['Use a splitter', 'Choose a supply with the right connectors', 'Run it anyway', 'Remove the second fan'],
        answer: 1,
        why: 'Splitting one cable across two sockets overloads that cable. The correct answer is a unit with two real connectors.',
      },
    ],
  },
  {
    id: 'throttling',
    order: 11,
    title: 'Why a fast part runs slow',
    blurb: 'Spot thermal throttling, power limits and the cooler that is quietly holding you back.',
    minutes: 6,
    xp: 120,
    icon: 'cooler',
    partIds: ['cpu-r7-9800x3d', 'cooler-thermalright-pa120'],
    steps: [
      {
        title: 'Two different limits',
        text: 'A chip slows itself for two reasons: it is too hot, or it is drawing more power than the board allows. The first is a cooling problem, the second is a setting. They look identical from the outside because both end in lower frames.',
      },
      {
        title: 'How throttling feels',
        text: 'Frames start high and sag after a minute. A benchmark score is lower one run than the next. Fans ramp up and stay loud. None of these are crashes, which is why people blame the game instead of the cooler.',
      },
      {
        title: 'Temperature, not noise, is the clue',
        text: 'Watch the temperature under a long load. A chip sitting near its limit and still losing speed is being held by heat. A chip that is comfortably cool but slow is being held by a power or clock setting instead.',
      },
      {
        title: 'The usual culprits',
        text: 'A cooler rated for less heat than the chip produces, paste applied years ago and dried out, a case with no airflow path, or a tower cooler fitted backwards so it pushes air into the exhaust fan.',
      },
      {
        title: 'Fix the airflow before buying a cooler',
        text: 'Air must enter at the front and leave at the back or top. Blocked intake, a solid front panel or cables bundled across the fans cost more cooling than a slightly smaller cooler. Check that path first.',
      },
      {
        title: 'What the app shows',
        text: 'The performance page estimates a temperature for the chosen processor and cooler and warns when the cooler is under-sized. That warning is the same judgement a throttled machine makes in real life.',
      },
    ],
    quiz: [
      {
        q: 'Frames start high then sag after a minute of play. Most likely cause?',
        options: ['The drive is full', 'The chip is being throttled by heat or power', 'The monitor is too slow', 'The memory is too fast'],
        answer: 1,
        why: 'A part that starts fast and slows once heat builds is throttling. A storage or display problem does not behave that way.',
      },
      {
        q: 'The chip stays cool but still runs slower than expected. What is it?',
        options: ['A thermal limit', 'A power or clock limit', 'A broken fan', 'A missing driver'],
        answer: 1,
        why: 'Comfortable temperatures rule out heat. What is left is the power or clock setting the board enforces.',
      },
      {
        q: 'Cheapest first fix for a hot case?',
        options: ['Buy a bigger cooler', 'Fix the airflow path in and out', 'Lower the room temperature', 'Add more storage'],
        answer: 1,
        why: 'A cooler can only work with the air it is given. Blocked intake or exhaust wastes any cooler you buy.',
      },
    ],
  },
  {
    id: 'storage-layout',
    order: 12,
    title: 'Storage: speed, space and safety',
    blurb: 'Choose the right drive for each job and know what RAID really protects.',
    minutes: 6,
    xp: 120,
    icon: 'storage',
    partIds: ['ssd-samsung-980-1tb', 'hdd-seagate-2tb'],
    steps: [
      {
        title: 'Three kinds of drive',
        text: 'An NVMe drive plugs straight into the board and is the fastest. A SATA SSD uses a cable and is quick enough for most work. A hard drive spins a disk, is much slower, and is the cheapest per gigabyte.',
      },
      {
        title: 'Put the system where speed shows',
        text: 'Windows, the browser and the games you play most belong on the NVMe. A drive that is fast only helps what runs from it, so a fast drive full of photos is wasted money.',
      },
      {
        title: 'Keep bulk elsewhere',
        text: 'Photos, video and archives do not need speed, they need space. A large hard drive or a cheaper SATA SSD holds them at a fraction of the cost per gigabyte.',
      },
      {
        title: 'RAID is not a backup',
        text: 'Mirroring two drives (RAID 1) keeps working when one fails, which protects uptime, not your data. A deleted file is deleted on both drives at once, and a power surge or ransomware reaches both. Only a copy on another device is a backup.',
      },
      {
        title: 'Do not fill it to the top',
        text: 'SSDs slow down sharply when nearly full, because the drive needs free space to reorganise itself. Leaving about a fifth free keeps writes fast and the drive healthy.',
      },
      {
        title: 'Watch the drive health',
        text: 'SSDs report how much of their write life is used up, and hard drives report reallocated sectors. A drive that starts reporting errors is telling you to copy your data now, not later.',
      },
    ],
    quiz: [
      {
        q: 'What does RAID 1 protect against?',
        options: ['A deleted file', 'A single drive failing', 'Ransomware', 'A power cut'],
        answer: 1,
        why: 'Mirroring survives one drive dying. Deletions, encryption and surges hit both copies at once.',
      },
      {
        q: 'Which drive should hold the operating system and main games?',
        options: ['The cheapest hard drive', 'The fastest NVMe drive', 'An external USB drive', 'Whichever is largest'],
        answer: 1,
        why: 'System and game load times come from the drive they sit on, so the fastest drive earns its place there.',
      },
      {
        q: 'Why does a nearly full SSD slow down?',
        options: ['It overheats', 'It needs free space to reorganise writes', 'The cable is too short', 'The fans stop'],
        answer: 1,
        why: 'Free space is working room for the drive. Leaving about a fifth empty keeps write speed up.',
      },
    ],
  },
];

export const LESSONS_BY_ID = Object.fromEntries(LESSONS.map((lesson) => [lesson.id, lesson]));

export function getLesson(id) {
  return LESSONS_BY_ID[id] || null;
}
