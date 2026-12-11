/* ============================================================
   TOEIC Speaking 실전 모의고사 — 추가 세트 D · E · F · G
   ------------------------------------------------------------
   · SET D: 유튜브 「토익스피킹 예상문제 5회」(JI93qXsad2E)의 주제 구성
     (기차 지연 · 신입사원 · 카페 · 거리·자전거 · 채용박람회 · 고교 봉사)을
     참고해 같은 유형·난이도로 새로 창작한 세트
   · SET E · F: 예약·배송·회의·쇼핑·여행·통근 소재로 새로 창작
   · SET G: 2026년 12월 1주차(12/5~12/6) 응시 후기·커뮤니티에서 확인된
     최근 경향(음악 주제 · 추천/조언 · 장단점 · 일정표 · even if 의견)을
     반영해 새로 창작 (실제 문항 복원이 아니라 경향 재구성)
   · 모든 지문·표·질문·모범답안은 자체 창작물입니다. 실제 기출 문장을
     옮긴 것이 아니며, 사진은 생성 이미지입니다.
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 표 ---------------- */
  window.TABLES = window.TABLES || {};
  Object.assign(window.TABLES, {
    setD: {
      title: 'Hanul Career Expo',
      subtitle: 'Saturday, November 14 · Hanul Convention Center, Hall C',
      head: ['Time', 'Program', 'Location', 'Note'],
      rows: [
        ['9:30 – 10:00', 'Opening Remarks', 'Main Stage', ''],
        ['10:00 – 11:30', 'Company Booths (Part 1)', 'Hall C', { text: 'Over 40 companies', tone: 'ok' }],
        ['11:30 – 12:30', 'Workshop: Writing a Strong Resume', 'Room 201', ''],
        ['12:30 – 1:30', 'Lunch Break', '—', ''],
        ['1:30 – 3:00', 'Company Booths (Part 2)', 'Hall C', ''],
        ['2:00 – 3:00', { text: 'Workshop: Interview Skills', strike: true }, 'Room 202', { text: 'Moved to 3:30', tone: 'warn' }],
        ['3:30 – 4:30', 'Workshop: Interview Skills', 'Room 202', { text: 'Time changed', tone: 'warn' }]
      ],
      footnote: 'Free admission · Bring several copies of your resume. Strikethrough = original schedule changed.'
    },
    setE: {
      title: 'Online Order — Delivery Schedule',
      subtitle: 'Order #A-4821 · placed November 8',
      head: ['Item', 'Ordered', 'Arrives', 'Carrier', 'Note'],
      rows: [
        ['Desk Lamp', 'Nov. 8', 'Nov. 11', 'Hanul Express', ''],
        ['Office Chair', 'Nov. 8', 'Nov. 13', 'Hanul Express', { text: 'Assembled option', tone: 'ok' }],
        ['Wireless Keyboard', 'Nov. 9', 'Nov. 15', 'Blue Post', ''],
        ['Monitor Stand', 'Nov. 9', { text: 'Nov. 12', strike: true }, 'Blue Post', { text: 'Delayed to Nov. 18', tone: 'warn' }],
        ['Desk Organizer', 'Nov. 10', 'Nov. 14', 'Hanul Express', ''],
        ['Notebook Set', 'Nov. 10', 'Nov. 14', 'Blue Post', { text: 'Free gift wrap', tone: 'ok' }]
      ],
      footnote: 'Delivery may take one extra day for island areas.'
    },
    setF: {
      title: 'Winter Workshop Schedule',
      subtitle: 'Riverside Community Center · Saturday, December 5',
      head: ['Time', 'Session', 'Room', 'Instructor', 'Note'],
      rows: [
        ['9:00 – 10:00', 'Photography Basics', 'Studio A', 'M. Larsen', ''],
        ['10:30 – 12:00', 'Handmade Soap', 'Craft Room', 'J. Yoon', { text: 'Materials fee $10', tone: 'ok' }],
        ['12:00 – 1:00', 'Lunch Break', '—', '—', ''],
        ['1:00 – 2:30', { text: 'Home Baking', strike: true }, 'Kitchen', 'S. Park', { text: 'Canceled', tone: 'warn' }],
        ['1:30 – 3:00', 'Watercolor Painting', 'Studio B', 'A. Novak', ''],
        ['3:30 – 4:30', 'Indoor Gardening', 'Studio A', 'J. Yoon', { text: 'Seed kit included', tone: 'ok' }]
      ],
      footnote: 'Each session has 12 seats. Please arrive ten minutes early.'
    },
    setG: {
      title: 'December Delivery Status',
      subtitle: 'Customer: J. Han · Order #B-7719',
      head: ['Order', 'Item', 'Status', 'Date', 'Note'],
      rows: [
        ['1', 'Winter Coat', 'Delivered', 'Dec. 2', { text: 'Signature required', tone: 'ok' }],
        ['2', 'Wireless Earbuds', 'In transit', 'Dec. 5', ''],
        ['3', 'Desk Calendar', 'Preparing', 'Dec. 8', ''],
        ['4', 'Running Shoes', { text: 'In transit', strike: true }, 'Dec. 4', { text: 'Returned to sender', tone: 'warn' }],
        ['5', 'Running Shoes', 'Resent', 'Dec. 9', { text: 'New delivery date', tone: 'warn' }],
        ['6', 'Gift Box', 'Delivered', 'Dec. 6', { text: 'Left at door', tone: 'ok' }]
      ],
      footnote: 'Items marked with a line were returned and sent again.'
    }
  });

  const D = '2026.12.12 자료';
  const DNOTE = '유튜브 「토익스피킹 예상문제 5회」(JI93qXsad2E) 주제 구성을 참고해 자체 창작 · 실제 기출 문장 아님';

  /* ============================================================
     SET D — 5회 영상 주제 구성 (창작)
     ============================================================ */
  const SET_D = {
    id: 'setD',
    label: 'SET D',
    title: '5회 유형 · 기차역의 아침',
    blurb: '기차 지연 안내 · 신입사원 오리엔테이션 · 카페 · 거리의 자전거 · 채용박람회 · 고교 봉사',
    tags: ['#기차 지연', '#사내 안내', '#카페', '#거리·자전거', '#채용박람회', '#봉사 의무화'],
    questions: [
      {
        n: 1, part: 1, label: '기차역 안내 방송 — 열차 지연', prep: 45, answer: 45,
        date: D, dateNote: DNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Good morning, passengers. The eight forty express train to Harbor City has been delayed by about twenty minutes because of a signal problem near the bridge. Passengers traveling to Harbor City should wait on platform four. If you are in a hurry, the local train leaving platform two at nine o\u2019clock will also take you there, but it stops at every station. We apologize for the delay and will give another update in ten minutes. Thank you for your patience.',
        model: 'Good morning, passengers. The eight forty express train to Harbor City has been delayed by about twenty minutes because of a signal problem near the bridge. Passengers traveling to Harbor City should wait on platform four. If you are in a hurry, the local train leaving platform two at nine o\u2019clock will also take you there, but it stops at every station. We apologize for the delay and will give another update in ten minutes. Thank you for your patience.',
        keys: [
          '"Good morning, passengers." 는 안내 방송처럼 차분하고 또렷하게',
          '숫자는 정확히: eight forty / twenty minutes / platform four / platform two / nine o\u2019clock',
          '이유는 한 덩어리로: because of a signal problem near the bridge',
          '대안 안내(If you are in a hurry ~)는 살짝 빠르게, 마지막 사과 문장은 천천히'
        ],
        tip: '공항·역 안내 방송은 "호출 → 상황 → 대안 → 사과" 네 부분입니다. 숫자와 승강장 번호에서 끊기지 않는 것이 핵심입니다.'
      },
      {
        n: 2, part: 1, label: '신입사원 오리엔테이션 안내', prep: 45, answer: 45,
        date: D, dateNote: DNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Welcome to Northfield Trading. All new employees are invited to an orientation session on Monday, March 3rd at ten in the morning. The session will be held in the training room on the fifth floor and will last about two hours. During the orientation, you will learn about company policies, your benefits, and the tools we use every day. Please bring your identification card and a notebook. If you cannot attend, contact the human resources office by Friday. We look forward to meeting you.',
        model: 'Welcome to Northfield Trading. All new employees are invited to an orientation session on Monday, March 3rd at ten in the morning. The session will be held in the training room on the fifth floor and will last about two hours. During the orientation, you will learn about company policies, your benefits, and the tools we use every day. Please bring your identification card and a notebook. If you cannot attend, contact the human resources office by Friday. We look forward to meeting you.',
        keys: [
          '"Welcome to Northfield Trading." 는 밝게, 회사 이름은 한 덩어리로',
          '날짜·시간·장소: Monday, March 3rd / ten in the morning / the training room on the fifth floor',
          '나열(policies, benefits, and tools)은 리듬을 살려',
          '마지막 "We look forward to meeting you." 는 부드럽게 마무리'
        ],
        tip: '사내 안내문은 날짜·장소·준비물 세 가지가 채점 포인트입니다. 준비물 문장은 또박또박 읽으세요.'
      },
      {
        n: 3, part: 2, label: '카페 — 카운터에서 주문 받는 바리스타', prep: 45, answer: 30,
        date: D, dateNote: DNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/cafe.jpg',
        imageAlt: '카페 카운터 뒤에서 주문을 받으며 미소 짓는 바리스타와 진열된 디저트',
        model: 'This picture was taken inside a small cafe. In the middle of the picture, a woman with short hair is standing behind the counter. She is wearing a green apron over a white shirt, and she is smiling at a customer. On the counter, there is a cash register and a small card reader. On the left side, I can see a glass case full of cookies and cakes. In the background, there are wooden shelves with coffee beans and paper cups. It looks like a quiet morning at a neighborhood cafe.',
        keys: [
          '장소: inside a small cafe',
          '중심 인물: a woman with short hair is standing behind the counter',
          '옷·행동: wearing a green apron / smiling at a customer',
          '사물·배경: cash register, glass case full of cookies, wooden shelves',
          '추측 마무리: It looks like a quiet morning at a neighborhood cafe.'
        ],
        tip: '실내 사진은 "장소 → 카운터/테이블 → 인물 → 배경 진열 → 분위기" 순서가 안정적입니다.'
      },
      {
        n: 4, part: 2, label: '거리 — 자전거를 세워 둔 골목', prep: 45, answer: 30,
        date: D, dateNote: DNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/bicycles.jpg',
        imageAlt: '벽돌 건물 옆 골목에 자전거 여러 대가 세워져 있고 지나가는 사람이 있는 거리',
        model: 'This picture was taken on a narrow street in the city. On the right side, several bicycles are parked along a brick wall. The closest bicycle is red and has a basket on the front. In the background, a man in a dark jacket is walking toward the camera, and a woman with a shopping bag is crossing the street behind him. There are small plants in pots near the wall, and the street is shaded by tall buildings. It looks like an ordinary afternoon in a busy neighborhood.',
        keys: [
          '장소: on a narrow street in the city',
          '중심 사물: several bicycles are parked along a brick wall',
          '세부: the closest bicycle is red and has a basket',
          '사람: a man in a dark jacket is walking toward the camera',
          '마무리 추측: an ordinary afternoon in a busy neighborhood'
        ],
        tip: '사물이 중심이면 "사물 → 가장 가까운 것 → 사람 → 배경" 순서로 말하면 30초가 자연스럽게 찹니다.'
      },
      {
        n: 5, part: 3, label: '채용박람회 — 어떻게 알았고 누구와 왔는지', prep: 3, answer: 15,
        date: D, dateNote: DNOTE, kind: 'audio',
        questionKo: '채용박람회 소식을 어떻게 알게 되었고, 누구와 함께 왔나요?',
        speak: 'Imagine that a job fair is being held in your city this weekend. How did you hear about it, and who did you come with?',
        questionText: 'How did you hear about the job fair, and who did you come with?',
        model: 'I heard about the job fair from my university\u2019s career center, and I came with two of my classmates. We saw a notice on the school website last week, so we decided to visit together. We have already talked to three companies.',
        keys: [
          '두 질문에 모두 답: heard about it from my university\u2019s career center / came with two of my classmates',
          '구체적 세부: a notice on the school website last week',
          '한 문장 더: We have already talked to three companies.'
        ],
        tip: 'Part 3 Q5는 "어떻게 알았는지 + 누구와" 두 조각이면 충분합니다. 첫 문장을 바로 답으로 시작하세요.'
      },
      {
        n: 6, part: 3, label: '채용박람회 — 가장 관심 있었던 부스', prep: 3, answer: 15,
        date: D, dateNote: DNOTE, kind: 'audio',
        questionKo: '가장 관심이 갔던 회사 부스는 어디였고, 왜였나요?',
        speak: 'Which company booth interested you the most, and why?',
        questionText: 'Which company booth interested you the most, and why?',
        model: 'The booth that interested me the most was a small software company. They showed a simple app they had made for students, and the manager explained how the team works. I liked it because the work sounded creative and the people were very friendly.',
        keys: [
          '선택을 첫 문장에: a small software company',
          '본 것 하나: They showed a simple app they had made for students.',
          '이유: because the work sounded creative and the people were friendly',
          '15초이므로 이유는 한 개면 충분'
        ],
        tip: '"Which ~ interested you the most, and why?" 는 선택 + 본 것 + 이유 순서로 답하면 15초가 정확히 찹니다.'
      },
      {
        n: 7, part: 3, label: '채용박람회 — 처음 가는 사람에게 추천 (보기 3개)', prep: 3, answer: 30,
        date: D, dateNote: DNOTE, kind: 'audio',
        questionKo: '채용박람회에 처음 가는 사람에게 무엇을 추천하시겠어요? ① 짧은 자기소개 준비 ② 이력서 여러 부 준비 ③ 최대한 많은 담당자와 대화',
        speak: 'What would you recommend to someone who is visiting a job fair for the first time? Choose one: preparing a short self-introduction, bringing many copies of your resume, or talking to as many recruiters as possible.',
        questionText: 'What would you recommend to someone who is visiting a job fair for the first time? (preparing a short self-introduction / bringing many copies of your resume / talking to as many recruiters as possible)',
        options: ['short self-introduction', 'many copies of your resume', 'talk to many recruiters'],
        model: 'I would recommend preparing a short self-introduction. First, you only have a minute or two at each booth, so a clear introduction helps you make a strong first impression. For example, last year my friend practiced a thirty-second introduction, and the recruiter remembered her the next day. Second, it makes you feel less nervous. When you know what to say first, you can talk more calmly. That is why I recommend preparing a short self-introduction.',
        keys: [
          '추천을 첫 문장에: I would recommend preparing a short self-introduction.',
          '이유 1: you only have a minute or two at each booth',
          '예시: For example, last year my friend practiced a thirty-second introduction',
          '이유 2: it makes you feel less nervous',
          '정리: That is why I recommend ~'
        ],
        tip: '보기 3개 중 하나를 고르는 Q7은 "고른 것 → 이유 2개 → 정리" 틀이 가장 안정적입니다.'
      },
      {
        n: 8, part: 4, label: '채용박람회 일정표 — 첫 프로그램', prep: 3, answer: 15,
        date: D, dateNote: DNOTE, kind: 'table', tableId: 'setD',
        questionKo: '행사는 몇 시에 시작하고, 첫 프로그램은 무엇인가요?',
        speak: 'When does the event start, and what is the first program?',
        questionText: 'When does the event start, and what is the first program?',
        model: 'The event starts at nine thirty in the morning, and the first program is the Opening Remarks. It will be held on the Main Stage and lasts for thirty minutes. After that, the company booths open at ten.',
        keys: [
          '첫 줄 확인: 9:30 – 10:00 / Opening Remarks',
          '장소: on the Main Stage',
          '표의 다음 줄로 한 문장 더: the company booths open at ten',
          '시간 읽기: nine thirty in the morning'
        ],
        tip: 'Q8은 표의 첫 줄을 그대로 읽으면 됩니다. 시간 → 프로그램 → 장소 순서로 붙이세요.'
      },
      {
        n: 9, part: 4, label: '채용박람회 일정표 — 취소선이 그어진 워크숍', prep: 3, answer: 15,
        date: D, dateNote: DNOTE, kind: 'table', tableId: 'setD',
        questionKo: '면접 기술 워크숍이 2시라고 들었는데, 맞나요?',
        speak: 'I heard that the Interview Skills workshop is at two o\u2019clock. Is that correct?',
        questionText: 'I heard that the Interview Skills workshop is at two o\u2019clock. Is that correct?',
        model: 'Actually, the time has been changed. The Interview Skills workshop was originally scheduled from two to three, but it has been moved to three thirty. It will still be held in Room 202 and will end at four thirty. I am sorry for the confusion.',
        keys: [
          '정정 표현: Actually, the time has been changed.',
          '원래 일정: was originally scheduled from two to three',
          '새 일정: has been moved to three thirty',
          '장소 유지: It will still be held in Room 202.',
          '사과 한 줄: I am sorry for the confusion.'
        ],
        tip: '취소선·메모가 있는 항목은 "Actually"로 시작해 원래 일정 → 바뀐 일정 순서로 정정합니다.'
      },
      {
        n: 10, part: 4, label: '채용박람회 일정표 — 이력서에 관한 두 프로그램', prep: 3, answer: 30,
        date: D, dateNote: DNOTE, kind: 'table', tableId: 'setD',
        questionKo: '이력서를 준비하고 있는데, 이력서와 관련된 프로그램을 모두 알려 주시겠어요?',
        speak: 'I am preparing my resume. Could you tell me about all the programs related to resumes?',
        questionText: 'I am preparing my resume. Could you tell me about all the programs related to resumes?',
        model: 'There are two programs that can help you. First, the workshop called Writing a Strong Resume is from eleven thirty to twelve thirty in Room 201. Second, the company booths are open from ten to eleven thirty and again from one thirty to three, and you can ask the recruiters to check your resume there. Both are free, so I recommend visiting the workshop first.',
        keys: [
          '두 항목을 대칭으로: First, ~ Second, ~',
          '워크숍 정보: Writing a Strong Resume / eleven thirty to twelve thirty / Room 201',
          '부스 정보: from ten to eleven thirty and again from one thirty to three',
          '마무리 추천: I recommend visiting the workshop first.'
        ],
        tip: 'Q10은 30초이므로 표에서 두 항목을 골라 First / Second로 나란히 말하면 안정적입니다.'
      },
      {
        n: 11, part: 5, label: '의견 — 고등학생 지역 봉사활동 의무화', prep: 45, answer: 60,
        date: D, dateNote: DNOTE, kind: 'opinion', title: 'Express your opinion on the topic.',
        questionKo: '고등학생에게 지역 봉사활동을 의무화해야 한다는 주장에 동의하나요? 구체적인 이유와 예시를 들어 주세요.',
        prompt: 'Do you agree or disagree with the following statement? High school students should be required to do volunteer work in their community. Give specific reasons or examples to support your opinion.',
        model: 'I agree that high school students should be required to do volunteer work in their community. I have two reasons. First, students can learn how to work with other people. For example, when I was in high school, my class cleaned a park every spring, and we had to plan the work together. It taught me how to cooperate. Second, volunteering helps students understand their neighborhood. They meet children, older people, and shop owners they would never meet at school. For these reasons, I think volunteer work should be part of the high school experience.',
        keys: [
          '의견 먼저: I agree that high school students should be required to ~',
          'I have two reasons. → First, students can learn how to work with other people.',
          '예시: For example, when I was in high school, my class cleaned a park every spring',
          'Second, volunteering helps students understand their neighborhood.',
          '결론: For these reasons, I think volunteer work should be part of the high school experience.'
        ],
        tip: '찬반 의견은 "의견 → 이유 2개(예시 1개) → For these reasons" 뼈대로 60초를 채웁니다.'
      }
    ]
  };

  /* ============================================================
     SET E — 예약 · 배송 · 쇼핑
     ============================================================ */
  const E = '2026.12.12 자료';
  const ENOTE = '자체 창작 문항 · 실제 기출 문장 아님';
  const SET_E = {
    id: 'setE',
    label: 'SET E',
    title: '기다림의 기술 · 예약과 배송',
    blurb: '호텔 예약 확인 · 배송 지연 안내 · 호텔 로비 · 식료품 진열 · 온라인 쇼핑 · 주문 배송표',
    tags: ['#호텔 예약', '#배송 지연', '#호텔 로비', '#식료품점', '#온라인 쇼핑', '#배송 일정표'],
    questions: [
      {
        n: 1, part: 1, label: '호텔 예약 확인 이메일', prep: 45, answer: 45,
        date: E, dateNote: ENOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Dear Ms. Park, thank you for choosing the Harbor View Hotel. This message confirms your reservation for two nights, from Friday, April 10th to Sunday, April 12th. Your room is a deluxe double room on the eighth floor with a view of the harbor. Breakfast is included and is served from seven to ten every morning. Please note that check-in begins at three in the afternoon, and a credit card is required at the front desk. If you need an airport shuttle, please reply to this message by April 5th. We look forward to welcoming you.',
        model: 'Dear Ms. Park, thank you for choosing the Harbor View Hotel. This message confirms your reservation for two nights, from Friday, April 10th to Sunday, April 12th. Your room is a deluxe double room on the eighth floor with a view of the harbor. Breakfast is included and is served from seven to ten every morning. Please note that check-in begins at three in the afternoon, and a credit card is required at the front desk. If you need an airport shuttle, please reply to this message by April 5th. We look forward to welcoming you.',
        keys: [
          '고객 이름과 호텔 이름은 정확히: Ms. Park / the Harbor View Hotel',
          '날짜: Friday, April 10th to Sunday, April 12th',
          '숫자·시간: the eighth floor / seven to ten / three in the afternoon',
          '"Please note that ~" 뒤 문장은 중요 정보라 조금 느리게',
          '마지막 인사 문장은 환영하는 톤으로'
        ],
        tip: '예약 확인 메일은 날짜·객실·체크인 시간·요청 기한 네 가지가 점수 포인트입니다.'
      },
      {
        n: 2, part: 1, label: '배송 지연 안내 문자', prep: 45, answer: 45,
        date: E, dateNote: ENOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Hello, this is Blue Post. We are writing to let you know that your package will arrive one day later than planned. Because of heavy snow in the northern area, delivery trucks are moving slowly. Your order, a pair of winter boots, was expected on Tuesday but will now arrive on Wednesday before six in the evening. You can check the driver\u2019s location on our website at any time. If you are not at home, the driver will leave the box at the door of your building. We are sorry for the delay and thank you for your understanding.',
        model: 'Hello, this is Blue Post. We are writing to let you know that your package will arrive one day later than planned. Because of heavy snow in the northern area, delivery trucks are moving slowly. Your order, a pair of winter boots, was expected on Tuesday but will now arrive on Wednesday before six in the evening. You can check the driver\u2019s location on our website at any time. If you are not at home, the driver will leave the box at the door of your building. We are sorry for the delay and thank you for your understanding.',
        keys: [
          '"Hello, this is Blue Post." 는 전화 안내처럼 시작',
          '이유: Because of heavy snow in the northern area',
          '일정 변화: was expected on Tuesday but will now arrive on Wednesday',
          '시간·조건: before six in the evening / at the door of your building',
          '끝은 사과와 감사 인사로 차분하게'
        ],
        tip: '"예정 → 변경" 구조의 안내문은 was expected / will now arrive 짝을 또렷하게 읽어야 합니다.'
      },
      {
        n: 3, part: 2, label: '호텔 로비 — 체크인하는 가족', prep: 45, answer: 30,
        date: E, dateNote: ENOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/hotel-lobby.jpg',
        imageAlt: '호텔 로비 카운터에서 직원과 이야기하는 가족과 캐리어',
        model: 'This picture was taken in the lobby of a hotel. In the middle of the picture, a family is standing at the front desk. The father is talking with a woman in a dark uniform, and he is holding his passport. Next to him, a girl in a yellow jacket is holding a small backpack. Two large suitcases are on the floor beside them. On the right side, there is a tall plant and a sofa, and in the background, I can see an elevator and a sign for the restaurant. It looks like they have just arrived for a trip.',
        keys: [
          '장소: in the lobby of a hotel',
          '중심 인물·행동: a family is standing at the front desk / the father is talking with a woman in a dark uniform',
          '세부: holding his passport / a girl in a yellow jacket / two large suitcases',
          '배경: a tall plant, a sofa, an elevator',
          '추측: It looks like they have just arrived for a trip.'
        ],
        tip: '여러 사람이 나오는 사진은 "가운데 → 옆 → 바닥의 사물 → 배경" 순서로 말하면 빠뜨리지 않습니다.'
      },
      {
        n: 4, part: 2, label: '식료품점 — 과일 진열대', prep: 45, answer: 30,
        date: E, dateNote: ENOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/grocery.jpg',
        imageAlt: '식료품점에서 과일과 채소가 진열된 매대 앞에서 장을 보는 사람들',
        model: 'This picture was taken inside a grocery store. In the foreground, there are wooden boxes full of fruit, and I can see apples, oranges, and green grapes. Each box has a small price sign on it. Behind the fruit, a woman in a gray sweater is holding a basket and looking at the vegetables. On the left side, a man is putting a bag of tomatoes into his cart. In the background, there are long shelves with bottles and boxes, and the store looks bright and clean.',
        keys: [
          '장소: inside a grocery store',
          '가까운 사물: wooden boxes full of fruit — apples, oranges, and green grapes',
          '사람: a woman in a gray sweater is holding a basket',
          '배경: long shelves with bottles and boxes',
          '마무리: the store looks bright and clean'
        ],
        tip: '진열대 사진은 "가까운 사물 → 그 옆 사람 → 배경 → 전체 분위기" 순서가 좋습니다.'
      },
      {
        n: 5, part: 3, label: '온라인 쇼핑 — 마지막으로 산 물건', prep: 3, answer: 15,
        date: E, dateNote: ENOTE, kind: 'audio',
        questionKo: '최근에 온라인으로 산 물건은 무엇이고, 어땠나요?',
        speak: 'I am doing a survey about online shopping. What was the last thing you bought online, and how was it?',
        questionText: 'What was the last thing you bought online, and how was it?',
        model: 'The last thing I bought online was a pair of running shoes. I ordered them two weeks ago, and they arrived in three days. The size was right, so I was happy with the purchase.',
        keys: [
          '물건: a pair of running shoes',
          '시점·배송: ordered them two weeks ago / arrived in three days',
          '평가 한 문장: The size was right, so I was happy with the purchase.'
        ],
        tip: 'Q5는 "무엇 + 언제 + 어땠는지" 세 조각이면 15초가 꽉 찹니다.'
      },
      {
        n: 6, part: 3, label: '온라인 쇼핑 — 주로 언제 하는지', prep: 3, answer: 15,
        date: E, dateNote: ENOTE, kind: 'audio',
        questionKo: '온라인 쇼핑은 주로 언제 하나요? 왜 그때 하나요?',
        speak: 'When do you usually shop online, and why?',
        questionText: 'When do you usually shop online, and why?',
        model: 'I usually shop online late at night, around ten o\u2019clock. That is when I have free time after work, and the stores are closed anyway. I like it because I can compare prices without rushing.',
        keys: [
          '시점: late at night, around ten o\u2019clock',
          '이유 1: I have free time after work and the stores are closed',
          '이유 2: I can compare prices without rushing',
          '첫 문장에 시점을 바로 답하기'
        ],
        tip: '"When ~, and why?" 는 시점 → 이유 2개 순서면 충분합니다. 구체적인 시각을 넣으면 좋습니다.'
      },
      {
        n: 7, part: 3, label: '온라인 쇼핑 — 좋은 점과 나쁜 점', prep: 3, answer: 30,
        date: E, dateNote: ENOTE, kind: 'audio',
        questionKo: '온라인 쇼핑의 장점과 단점은 무엇인가요?',
        speak: 'What are the advantages and disadvantages of shopping online?',
        questionText: 'What are the advantages and disadvantages of shopping online?',
        model: 'There are both advantages and disadvantages to shopping online. One advantage is that you can find almost anything without leaving your home. For example, I bought a book last month that was not available in any store near me. On the other hand, one disadvantage is that you cannot see the product before you pay. I once ordered a jacket that looked different from the photo. Overall, I think online shopping is convenient if you check the reviews carefully.',
        keys: [
          '시작: There are both advantages and disadvantages to ~',
          '장점: One advantage is that you can find almost anything without leaving home.',
          '예시: I bought a book last month that was not available in any store near me.',
          '단점: On the other hand, one disadvantage is that you cannot see the product first.',
          '마무리: Overall, I think ~ if you check the reviews carefully.'
        ],
        tip: '장단점 문항은 "Both → One advantage → On the other hand → Overall" 네 문장 틀이면 30초가 정확합니다.'
      },
      {
        n: 8, part: 4, label: '주문 배송표 — 첫 번째 물건', prep: 3, answer: 15,
        date: E, dateNote: ENOTE, kind: 'table', tableId: 'setE',
        questionKo: '주문한 물건 중 첫 번째는 무엇이고, 언제 도착하나요?',
        speak: 'What is the first item on the order, and when will it arrive?',
        questionText: 'What is the first item on the order, and when will it arrive?',
        model: 'The first item is a desk lamp, and it will arrive on November 11th. It was ordered on November 8th, and it is being delivered by Hanul Express. The order number is A-4821.',
        keys: [
          '첫 줄 확인: Desk Lamp / Nov. 11',
          '주문일: ordered on November 8th',
          '배송사: delivered by Hanul Express',
          'Q8은 정보만 정확히: 물건 → 도착일 → 배송사'
        ],
        tip: 'Q8은 표의 첫 줄에서 "물건 + 날짜"를 정확히 읽는 것이 전부입니다. 읽는 법을 미리 정해 두세요.'
      },
      {
        n: 9, part: 4, label: '주문 배송표 — 도착일이 바뀐 물건', prep: 3, answer: 15,
        date: E, dateNote: ENOTE, kind: 'table', tableId: 'setE',
        questionKo: '모니터 받침대가 11월 12일에 온다고 들었는데, 맞나요?',
        speak: 'I heard that the monitor stand will arrive on November 12th. Is that right?',
        questionText: 'I heard that the monitor stand will arrive on November 12th. Is that right?',
        model: 'Actually, that has changed. The monitor stand was supposed to arrive on November 12th, but it has been delayed to November 18th. The carrier is still Blue Post, and the order number is A-4821. I am sorry for the change.',
        keys: [
          '정정: Actually, that has changed.',
          '원래 날짜 → 새 날짜: was supposed to arrive on November 12th / delayed to November 18th',
          '유지되는 정보: still Blue Post',
          '사과 한 줄: I am sorry for the change.'
        ],
        tip: '9번은 질문의 정보를 먼저 부정하고 정확한 값을 말합니다. "was supposed to ~ but has been delayed"를 통째로 외우세요.'
      },
      {
        n: 10, part: 4, label: '주문 배송표 — 같은 배송사 두 물건', prep: 3, answer: 30,
        date: E, dateNote: ENOTE, kind: 'table', tableId: 'setE',
        questionKo: '블루 포스트로 오는 물건이 두 개라고 들었어요. 자세히 알려 주시겠어요?',
        speak: 'I heard that two items are coming by Blue Post. Could you tell me about them in detail?',
        questionText: 'I heard that two items are coming by Blue Post. Could you tell me about them in detail?',
        model: 'Yes, there are two items from Blue Post. The first one is a wireless keyboard, which will arrive on November 15th. The second one is a monitor stand, and its date has been changed to November 18th. Both were ordered in November, and the keyboard costs less than the monitor stand. Please keep the new date in mind for the stand.',
        keys: [
          '개수 먼저: there are two items from Blue Post',
          'First: a wireless keyboard will arrive on November 15th.',
          'Second: a monitor stand, and its date has been changed to November 18th',
          '마무리 안내: Please keep the new date in mind.'
        ],
        tip: 'Q10은 "개수 → First → Second → 한 줄 안내" 구조. 두 항목의 순서를 표 순서대로 말하면 헷갈리지 않습니다.'
      },
      {
        n: 11, part: 5, label: '의견 — 매장 쇼핑 vs 온라인 쇼핑', prep: 45, answer: 60,
        date: E, dateNote: ENOTE, kind: 'opinion', title: 'Express your opinion on the topic.',
        questionKo: '물건을 살 때 매장에서 직접 사는 것과 온라인으로 사는 것 중 무엇을 선호하나요? 구체적인 이유와 예시를 들어 주세요.',
        prompt: 'Some people prefer to buy things in stores, while others prefer to shop online. Which do you prefer? Give specific reasons or examples to support your opinion.',
        model: 'I prefer to shop online for most things. I have two reasons. First, it saves a lot of time. For example, last month I needed a new printer, and instead of visiting three stores, I compared prices on my phone during lunch and ordered it in ten minutes. Second, online stores usually have more choices. Products that are sold out in my town are often available on the website. Of course, I sometimes visit a store when I want to see something in person, such as shoes. For these reasons, I usually prefer shopping online.',
        keys: [
          '선호 먼저: I prefer to shop online for most things.',
          'I have two reasons. → First, it saves a lot of time.',
          '예시: last month I needed a new printer ~ ordered it in ten minutes',
          'Second, online stores usually have more choices.',
          '반대 상황도 한 줄 인정: I sometimes visit a store when I want to see something in person.'
        ],
        tip: '선호 문항은 "선호 → 이유 2개 + 예시 → 양보 한 줄 → For these reasons" 로 60초를 채웁니다.'
      }
    ]
  };

  /* ============================================================
     SET F — 여행 · 통근 · 워크숍
     ============================================================ */
  const F = '2026.12.12 자료';
  const SET_F = {
    id: 'setF',
    label: 'SET F',
    title: '겨울의 이동 · 통근과 워크숍',
    blurb: '통근 셔틀 안내 · 워크숍 접수 · 공항 · 회의실 · 여행 설문 · 겨울 워크숍 일정표',
    tags: ['#통근 셔틀', '#워크숍 접수', '#공항', '#회의실', '#여행', '#워크숍 일정표'],
    questions: [
      {
        n: 1, part: 1, label: '회사 통근 셔틀 시간 변경 안내', prep: 45, answer: 45,
        date: F, dateNote: ENOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Attention, employees. Starting next Monday, the morning shuttle bus will leave the subway station ten minutes earlier. The bus will depart at seven twenty instead of seven thirty, because of new traffic rules near the factory. The route and the stops will stay the same, and the bus will still arrive at the main gate before eight. Employees who use the shuttle should plan to arrive at the station by seven fifteen. If you have any questions, please call the facilities office at extension 240. Thank you.',
        model: 'Attention, employees. Starting next Monday, the morning shuttle bus will leave the subway station ten minutes earlier. The bus will depart at seven twenty instead of seven thirty, because of new traffic rules near the factory. The route and the stops will stay the same, and the bus will still arrive at the main gate before eight. Employees who use the shuttle should plan to arrive at the station by seven fifteen. If you have any questions, please call the facilities office at extension 240. Thank you.',
        keys: [
          '"Attention, employees." 는 사내 방송처럼 또렷하게',
          '변경 전·후 시간: seven twenty instead of seven thirty',
          '이유: because of new traffic rules near the factory',
          '숫자: before eight / by seven fifteen / extension 240',
          '마지막 문의 안내는 안내 톤으로'
        ],
        tip: '시간 변경 공지는 "바뀐 시간 → 원래 시간 → 이유 → 주의사항" 흐름입니다. 숫자에서 끊기지 않게 하세요.'
      },
      {
        n: 2, part: 1, label: '겨울 워크숍 참가 신청 안내', prep: 45, answer: 45,
        date: F, dateNote: ENOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'The Riverside Community Center is offering a winter workshop program for adults. This year, we have classes in photography, handmade soap, watercolor painting, and indoor gardening. Each class meets once a week for four weeks, and the fee is forty dollars per class. All materials are provided, except for cameras and paintbrushes. You can register online or at the front desk until December 3rd. Early registration is recommended, because some classes fill up quickly. For more information, please visit our website or call us at 555-0142.',
        model: 'The Riverside Community Center is offering a winter workshop program for adults. This year, we have classes in photography, handmade soap, watercolor painting, and indoor gardening. Each class meets once a week for four weeks, and the fee is forty dollars per class. All materials are provided, except for cameras and paintbrushes. You can register online or at the front desk until December 3rd. Early registration is recommended, because some classes fill up quickly. For more information, please visit our website or call us at 555-0142.',
        keys: [
          '나열(photography, handmade soap, watercolor painting, and indoor gardening)은 리듬 있게',
          '기간·비용: once a week for four weeks / forty dollars per class',
          '예외: All materials are provided, except for cameras and paintbrushes.',
          '기한: until December 3rd / 전화번호 555-0142'
        ],
        tip: '프로그램 안내문은 나열 문장이 길어지기 쉽습니다. 마지막 항목만 내리고 나머지는 살짝 올려 리듬을 만드세요.'
      },
      {
        n: 3, part: 2, label: '공항 — 탑승 수속을 기다리는 승객', prep: 45, answer: 30,
        date: F, dateNote: ENOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/airport.jpg',
        imageAlt: '공항 탑승 수속 카운터 앞에 줄을 서서 기다리는 승객들',
        model: 'This picture was taken at an airport check-in area. On the left side, several passengers are standing in a line with their suitcases. The woman at the front is wearing a long coat and holding her ticket and passport. Behind her, a man is looking at his phone. In the middle of the picture, there is a large screen that shows flight information. On the right side, an airline employee in a blue uniform is standing behind the counter and smiling. It looks like a busy morning at the airport.',
        keys: [
          '장소: at an airport check-in area',
          '중심 인물: several passengers are standing in a line with their suitcases',
          '세부: wearing a long coat / holding her ticket and passport / looking at his phone',
          '배경·사물: a large screen that shows flight information / an airline employee behind the counter',
          '추측: a busy morning at the airport'
        ],
        tip: '공항·역처럼 넓은 장소는 "전체 → 앞쪽 인물 → 안내판 같은 사물 → 직원 → 분위기"가 좋습니다.'
      },
      {
        n: 4, part: 2, label: '회의실 — 화면을 보며 회의하는 동료들', prep: 45, answer: 30,
        date: F, dateNote: ENOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/meeting.jpg',
        imageAlt: '회의실에서 큰 화면에 띄운 자료를 보며 이야기하는 네 명의 동료',
        model: 'This picture was taken in a meeting room. In the middle of the picture, four people are sitting around a long table. A woman in a white shirt is pointing at the screen, and the others are looking at the chart on it. There are laptops, notebooks, and cups of coffee on the table. On the right side, a man in a gray sweater is writing something down. In the background, there is a large window with blinds. It looks like they are discussing a project together.',
        keys: [
          '장소: in a meeting room',
          '중심 인물: four people are sitting around a long table',
          '행동: A woman in a white shirt is pointing at the screen.',
          '사물: laptops, notebooks, and cups of coffee on the table',
          '배경·추측: a large window with blinds / discussing a project'
        ],
        tip: '회의 사진은 "인원 → 누가 무슨 행동 → 탁자 위 사물 → 배경" 순서로 30초를 채우면 안정적입니다.'
      },
      {
        n: 5, part: 3, label: '여행 — 마지막 여행지와 함께 간 사람', prep: 3, answer: 15,
        date: F, dateNote: ENOTE, kind: 'audio',
        questionKo: '마지막 여행은 어디로 갔고, 누구와 함께 갔나요?',
        speak: 'I am asking people about their travel habits. Where did you go on your last trip, and who did you go with?',
        questionText: 'Where did you go on your last trip, and who did you go with?',
        model: 'On my last trip, I went to Gyeongju with my younger brother. We stayed there for two nights and visited a temple and a lake. We went in October, so the weather was cool and the trees were beautiful.',
        keys: [
          '장소: I went to Gyeongju',
          '동행: with my younger brother',
          '기간·세부: stayed for two nights / visited a temple and a lake',
          '한 줄 더: the weather was cool and the trees were beautiful'
        ],
        tip: '여행 문항은 지명 + 동행 + 기간 + 한 장면이면 15초가 자연스럽게 찹니다.'
      },
      {
        n: 6, part: 3, label: '여행 — 여행지를 고르는 기준', prep: 3, answer: 15,
        date: F, dateNote: ENOTE, kind: 'audio',
        questionKo: '여행지를 고를 때 가장 중요하게 보는 것은 무엇인가요?',
        speak: 'What is the most important thing when you choose a place to travel?',
        questionText: 'What is the most important thing when you choose a place to travel?',
        model: 'The most important thing for me is how easy it is to get there. I do not have a car, so I usually choose places that I can reach by train in less than three hours. That way, I can spend more time enjoying the trip.',
        keys: [
          '기준을 첫 문장에: how easy it is to get there',
          '이유·상황: I do not have a car, so I choose places I can reach by train',
          '결과: I can spend more time enjoying the trip.'
        ],
        tip: '기준 문항은 "기준 → 내 상황 → 그래서 생기는好处(장점)" 세 문장이면 충분합니다.'
      },
      {
        n: 7, part: 3, label: '여행 — 혼자 vs 함께 (장단점)', prep: 3, answer: 30,
        date: F, dateNote: ENOTE, kind: 'audio',
        questionKo: '혼자 여행하는 것과 함께 여행하는 것의 장단점은 무엇인가요?',
        speak: 'What are the advantages and disadvantages of traveling alone and traveling with other people?',
        questionText: 'What are the advantages and disadvantages of traveling alone and traveling with other people?',
        model: 'Both ways have good and bad points. When you travel alone, you can decide everything by yourself, such as where to eat and when to leave. For example, I once changed my plan in the middle of a trip and stayed one more day. However, you may feel lonely in the evening. When you travel with friends, it is more fun and safer, but you sometimes have to wait for other people. Overall, I think traveling with one or two friends is the best choice for me.',
        keys: [
          '양쪽을 다 다루기: Both ways have good and bad points.',
          '혼자: you can decide everything by yourself / 예시 one more day',
          '함께: it is more fun and safer, but you sometimes have to wait',
          '마무리: Overall, I think ~ is the best choice for me.'
        ],
        tip: '두 가지를 비교하는 30초 문항은 "양쪽 장점 → 양쪽 단점 → 내 선택" 순서로 말하면 시간이 남지 않습니다.'
      },
      {
        n: 8, part: 4, label: '겨울 워크숍 일정표 — 첫 수업', prep: 3, answer: 15,
        date: F, dateNote: ENOTE, kind: 'table', tableId: 'setF',
        questionKo: '첫 번째 수업은 몇 시에 시작하고, 어디에서 하나요?',
        speak: 'When does the first class start, and where is it held?',
        questionText: 'When does the first class start, and where is it held?',
        model: 'The first class starts at nine in the morning and is held in Studio A. It is the Photography Basics class, and the instructor is M. Larsen. The class lasts for one hour.',
        keys: [
          '첫 줄: 9:00 – 10:00 / Photography Basics / Studio A',
          '강사: M. Larsen',
          '길이: lasts for one hour',
          '시간 읽기: at nine in the morning'
        ],
        tip: 'Q8은 표의 첫 줄에서 시간·장소를 정확히. 수업 이름과 강사까지 붙이면 여유가 생깁니다.'
      },
      {
        n: 9, part: 4, label: '겨울 워크숍 일정표 — 취소된 수업', prep: 3, answer: 15,
        date: F, dateNote: ENOTE, kind: 'table', tableId: 'setF',
        questionKo: '홈 베이킹 수업을 들으려고 하는데, 1시에 시작하나요?',
        speak: 'I would like to take the Home Baking class. Does it start at one o\u2019clock?',
        questionText: 'I would like to take the Home Baking class. Does it start at one o\u2019clock?',
        model: 'I am sorry, but that class has been canceled. The Home Baking class was scheduled from one to two thirty, but it will not be held this time. Instead, you could take the Watercolor Painting class at one thirty in Studio B. I am sorry for the inconvenience.',
        keys: [
          '취소 안내: I am sorry, but that class has been canceled.',
          '원래 일정: was scheduled from one to two thirty',
          '대안 제시: you could take the Watercolor Painting class at one thirty in Studio B',
          '사과: I am sorry for the inconvenience.'
        ],
        tip: '취소 문항은 "취소되었다 → 원래 일정 → 대안" 순서로 답하면 질문에 정확히 답한 것이 됩니다.'
      },
      {
        n: 10, part: 4, label: '겨울 워크숍 일정표 — 오후 두 수업', prep: 3, answer: 30,
        date: F, dateNote: ENOTE, kind: 'table', tableId: 'setF',
        questionKo: '오후에 열리는 수업 두 개를 자세히 알려 주시겠어요?',
        speak: 'Could you tell me about the two classes in the afternoon in detail?',
        questionText: 'Could you tell me about the two classes in the afternoon in detail?',
        model: 'There are two classes in the afternoon. The first one is Watercolor Painting, from one thirty to three in Studio B with A. Novak. The second one is Indoor Gardening, from three thirty to four thirty in Studio A with J. Yoon, and a seed kit is included. Both classes have twelve seats, so please arrive ten minutes early.',
        keys: [
          '개수 먼저: There are two classes in the afternoon.',
          'First: Watercolor Painting / one thirty to three / Studio B / A. Novak',
          'Second: Indoor Gardening / three thirty to four thirty / Studio A / J. Yoon',
          '공통 정보: twelve seats / arrive ten minutes early'
        ],
        tip: 'Q10은 "개수 → First(시간·장소·강사) → Second(시간·장소·강사) → 공통 안내" 로 30초를 정확히 채웁니다.'
      },
      {
        n: 11, part: 5, label: '의견 — 재택근무 확대', prep: 45, answer: 60,
        date: F, dateNote: ENOTE, kind: 'opinion', title: 'Express your opinion on the topic.',
        questionKo: '회사가 직원들에게 재택근무를 더 많이 허용해야 한다는 주장에 동의하나요? 구체적인 이유와 예시를 들어 주세요.',
        prompt: 'Some companies allow employees to work from home several days a week. Do you think companies should allow more employees to work from home? Give specific reasons or examples to support your opinion.',
        model: 'I agree that companies should allow more employees to work from home. I have two reasons. First, employees can save time. For example, when I worked at my previous company, I spent almost two hours a day on the bus. If I had worked from home twice a week, I could have used that time for rest or study. Second, people can focus better on tasks that need quiet. Many office workers say they finish reports faster at home. Of course, some jobs need to be done in the office, so the company should be flexible. For these reasons, I think more employees should be allowed to work from home.',
        keys: [
          '의견 먼저: I agree that companies should allow more employees to work from home.',
          'First, employees can save time. + 예시(통근 2시간)',
          'Second, people can focus better on tasks that need quiet.',
          '양보: some jobs need to be done in the office',
          '결론: For these reasons, I think ~'
        ],
        tip: '재택근무 주제는 "시간·집중력" 두 가지 이유가 가장 말하기 쉽습니다. 양보 한 줄을 넣으면 논리가 단단해집니다.'
      }
    ]
  };

  /* ============================================================
     SET G — 최근 경향 (2026년 12월 1주차)
     ============================================================ */
  const G = '2026.12.05~12.06 경향';
  const GNOTE = '12월 1주차(12/5·12/6) 응시 후기·커뮤니티에서 확인된 최근 경향을 반영한 자체 창작 문항 (실제 문항 복원 아님)';
  const SET_G = {
    id: 'setG',
    label: 'SET G',
    title: '최신 경향 · 12월 1주차',
    blurb: '생활용품 광고 · 겨울 음악 프로그램 · 시장 · 재즈 연주 · 음악 설문 · 배송 현황 · even if 의견',
    tags: ['#생활용품 광고', '#음악 프로그램', '#시장', '#재즈 연주', '#음악 설문', '#배송 현황', '#even if'],
    questions: [
      {
        n: 1, part: 1, label: '생활용품 광고 — 치약 세트', prep: 45, answer: 45,
        date: G, dateNote: GNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Take care of your smile with Fresh Mint toothpaste. Our new whitening formula removes coffee and tea stains in just two weeks, and it is gentle enough for sensitive teeth. This month, buy any two tubes and receive a free travel kit with a toothbrush and dental floss. Members can also download a five-dollar coupon from our website. Fresh Mint is available at all Hanul Mart stores and online. Visit us today and start your day with a brighter smile.',
        model: 'Take care of your smile with Fresh Mint toothpaste. Our new whitening formula removes coffee and tea stains in just two weeks, and it is gentle enough for sensitive teeth. This month, buy any two tubes and receive a free travel kit with a toothbrush and dental floss. Members can also download a five-dollar coupon from our website. Fresh Mint is available at all Hanul Mart stores and online. Visit us today and start your day with a brighter smile.',
        keys: [
          '제품 이름은 한 덩어리로: Fresh Mint toothpaste',
          '효과·기간: removes coffee and tea stains in just two weeks',
          '혜택: buy any two tubes → a free travel kit',
          '숫자: a five-dollar coupon / Hanul Mart',
          '마지막 권유 문장은 밝게'
        ],
        tip: '광고 지문은 "제품 → 효과 → 혜택 → 구매 안내" 흐름입니다. 조건(두 개 구매)과 혜택을 강조하세요.'
      },
      {
        n: 2, part: 1, label: '도서관 겨울 음악 프로그램 안내', prep: 45, answer: 45,
        date: G, dateNote: GNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'The Maple Library invites you to our winter music program. Every Saturday in December, local musicians will perform in the main hall from three to four in the afternoon. The program includes jazz, classical guitar, and traditional Korean music. Admission is free, but seats are limited, so please pick up a ticket at the information desk one hour before each performance. Children under seven must sit with an adult. We also offer a small cafe in the lobby where you can buy tea and cookies. We hope you enjoy these warm afternoons with us.',
        model: 'The Maple Library invites you to our winter music program. Every Saturday in December, local musicians will perform in the main hall from three to four in the afternoon. The program includes jazz, classical guitar, and traditional Korean music. Admission is free, but seats are limited, so please pick up a ticket at the information desk one hour before each performance. Children under seven must sit with an adult. We also offer a small cafe in the lobby where you can buy tea and cookies. We hope you enjoy these warm afternoons with us.',
        keys: [
          '일정: Every Saturday in December / from three to four in the afternoon',
          '장르 나열: jazz, classical guitar, and traditional Korean music',
          '조건: Admission is free, but seats are limited / one hour before each performance',
          '숫자·규칙: Children under seven must sit with an adult',
          '마지막 문장은 따뜻하게'
        ],
        tip: '프로그램 안내는 일정·장르·조건 세 부분입니다. "free, but limited" 처럼 대조를 살려 읽으면 억양 점수가 올라갑니다.'
      },
      {
        n: 3, part: 2, label: '시장 — 좌판이 늘어선 골목', prep: 45, answer: 30,
        date: G, dateNote: GNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/market.jpg',
        imageAlt: '야채와 과일을 진열한 천막 좌판이 늘어선 시장 골목',
        model: 'This picture was taken at an outdoor market. On both sides of the street, there are stalls with colorful vegetables and fruit under small tents. On the left side, an older woman in a purple jacket is arranging cabbages in a box. Beside her, a man is handing a plastic bag to a customer. In the middle of the picture, several people are walking slowly between the stalls. Above the tents, I can see signs with prices written on them. It looks like a lively morning at a traditional market.',
        keys: [
          '장소: at an outdoor market',
          '중심: stalls with colorful vegetables and fruit under small tents',
          '사람: an older woman in a purple jacket is arranging cabbages / a man handing a plastic bag',
          '배경: signs with prices above the tents',
          '추측: a lively morning at a traditional market'
        ],
        tip: '시장 사진은 "양쪽 좌판 → 가까운 사람 → 지나가는 사람 → 간판 → 분위기" 순서로 말하면 빠뜨리는 것이 없습니다.'
      },
      {
        n: 4, part: 2, label: '재즈 바 — 기타를 연주하는 연주자', prep: 45, answer: 30,
        date: G, dateNote: GNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/jazzbar.jpg',
        imageAlt: '작은 재즈 바에서 기타를 연주하는 남자와 바닥에 앉아 있는 여자',
        model: 'This picture was taken in a small jazz bar. In the middle of the picture, a man with glasses is sitting on a chair and playing the guitar. He is wearing a dark shirt, and his eyes are closed. On the right side, a woman with long curly hair is sitting on the floor and listening to him. There is a microphone stand next to the guitar player, and in the background, I can see warm lamps and pictures on the wall. The room looks quiet and cozy.',
        keys: [
          '장소: in a small jazz bar',
          '중심 인물: a man with glasses is playing the guitar',
          '세부: wearing a dark shirt / his eyes are closed',
          '오른쪽: a woman with long curly hair is sitting on the floor and listening',
          '배경·분위기: warm lamps and pictures on the wall / quiet and cozy'
        ],
        tip: '음악 연주 사진은 "연주자 → 악기 → 듣는 사람 → 조명·배경 → 분위기"로 이어가면 30초가 자연스럽습니다.'
      },
      {
        n: 5, part: 3, label: '음악 — 주로 어떤 음악을 듣는지', prep: 3, answer: 15,
        date: G, dateNote: GNOTE, kind: 'audio',
        questionKo: '주로 어떤 음악을 듣고, 왜 그 음악을 듣나요?',
        speak: 'I am doing a survey about music. What kind of music do you usually listen to, and why?',
        questionText: 'What kind of music do you usually listen to, and why?',
        model: 'I usually listen to quiet jazz and piano music. I listen to it while I work or read, because it helps me concentrate. It is also part of my evening routine, so it makes me feel relaxed.',
        keys: [
          '장르 첫 문장: quiet jazz and piano music',
          '언제: while I work or read',
          '이유 2개: it helps me concentrate / it makes me feel relaxed',
          '한 문장 더: it is part of my evening routine'
        ],
        tip: '음악 주제는 장르 + 언제 + 이유 두 가지면 15초가 정확히 찹니다.'
      },
      {
        n: 6, part: 3, label: '음악 — 언제 주로 듣는지', prep: 3, answer: 15,
        date: G, dateNote: GNOTE, kind: 'audio',
        questionKo: '음악은 보통 언제 듣나요?',
        speak: 'When do you usually listen to music?',
        questionText: 'When do you usually listen to music?',
        model: 'I usually listen to music on my way to work and before I go to bed. In the morning, I play upbeat songs to wake up, and at night, I play soft music to fall asleep. So I listen to music almost every day.',
        keys: [
          '두 시점: on my way to work and before I go to bed',
          '각각의 용도: upbeat songs to wake up / soft music to fall asleep',
          '빈도: almost every day'
        ],
        tip: '"When" 질문은 시점 두 개 + 각각의 이유 한 줄이면 15초가 꽉 찹니다.'
      },
      {
        n: 7, part: 3, label: '음악 — 어떤 기기로 듣는지 (보기 3개)', prep: 3, answer: 30,
        date: G, dateNote: GNOTE, kind: 'audio',
        questionKo: '음악을 들을 때 무엇을 주로 사용하나요? ① CD 플레이어 ② 인터넷 스트리밍 ③ 라디오',
        speak: 'Which do you usually use to listen to music: a CD player, an internet streaming service, or a radio?',
        questionText: 'Which do you usually use to listen to music: a CD player, an internet streaming service, or a radio? (CD player / internet streaming / radio)',
        options: ['CD player', 'internet streaming', 'radio'],
        model: 'I usually use an internet streaming service. First, I can listen to almost any song anywhere, so I do not need to carry CDs. For example, I made a playlist for my morning commute, and I listen to it on the bus every day. Second, the monthly fee is reasonable, and I can discover new artists easily. That is why I use a streaming service instead of a CD player or a radio.',
        keys: [
          '선택을 첫 문장에: I usually use an internet streaming service.',
          'First, I can listen to almost any song anywhere.',
          '예시: I made a playlist for my morning commute',
          'Second, the monthly fee is reasonable.',
          '정리: That is why I use ~'
        ],
        tip: '보기 3개 문항은 "선택 → 이유 2개(예시 1개) → 정리"를 그대로 쓰면 30초가 안정적입니다.'
      },
      {
        n: 8, part: 4, label: '배송 현황표 — 가장 먼저 도착한 물건', prep: 3, answer: 15,
        date: G, dateNote: GNOTE, kind: 'table', tableId: 'setG',
        questionKo: '주문한 물건 중 가장 먼저 도착한 것은 무엇인가요?',
        speak: 'Which item arrived first among your orders?',
        questionText: 'Which item arrived first among your orders?',
        model: 'The first item to arrive was the winter coat, and it was delivered on December 2nd. A signature was required, so the customer received it in person. The order number is B-7719.',
        keys: [
          '첫 줄: Winter Coat / Delivered / Dec. 2',
          '세부: A signature was required',
          '주문 번호: B-7719',
          '날짜 읽기: December second'
        ],
        tip: 'Q8은 표에서 가장 이른 날짜를 찾는 문제입니다. 물건 → 날짜 → 메모 순서로 답하세요.'
      },
      {
        n: 9, part: 4, label: '배송 현황표 — 반송된 운동화', prep: 3, answer: 15,
        date: G, dateNote: GNOTE, kind: 'table', tableId: 'setG',
        questionKo: '운동화가 12월 4일에 도착했다고 들었는데, 맞나요?',
        speak: 'I heard that the running shoes arrived on December 4th. Is that correct?',
        questionText: 'I heard that the running shoes arrived on December 4th. Is that correct?',
        model: 'Actually, that is not correct. The first pair of running shoes was sent back to the sender on December 4th, so it did not arrive. A new pair has been sent again, and it will be delivered on December 9th. I am sorry for the confusion.',
        keys: [
          '정정: Actually, that is not correct.',
          '원래 정보: was sent back to the sender on December 4th',
          '새 일정: A new pair has been sent again ~ December 9th',
          '사과: I am sorry for the confusion.'
        ],
        tip: '반송·재발송은 "반송되었다 → 다시 보냈다 → 새 날짜" 순서로 정정하면 정확합니다.'
      },
      {
        n: 10, part: 4, label: '배송 현황표 — 아직 오지 않은 물건 두 개', prep: 3, answer: 30,
        date: G, dateNote: GNOTE, kind: 'table', tableId: 'setG',
        questionKo: '아직 도착하지 않은 물건 두 개에 대해 자세히 알려 주시겠어요?',
        speak: 'Could you tell me about the two items that have not arrived yet?',
        questionText: 'Could you tell me about the two items that have not arrived yet?',
        model: 'There are two items that have not arrived yet. The first one is the wireless earbuds, which are in transit and will arrive on December 5th. The second one is the desk calendar, which is still being prepared and is expected on December 8th. The running shoes will also arrive on December 9th, because the first pair was returned.',
        keys: [
          '개수: There are two items that have not arrived yet.',
          'First: wireless earbuds / in transit / December 5th',
          'Second: desk calendar / still being prepared / December 8th',
          '추가 정보: the running shoes will arrive on December 9th'
        ],
        tip: 'Q10은 표에서 상태가 "도착 전"인 항목을 골라 First / Second로 정리합니다. 반송 항목까지 덧붙이면 좋습니다.'
      },
      {
        n: 11, part: 5, label: '의견 — 급여가 조금 줄어도 무료 점심 제공? (even if)', prep: 45, answer: 60,
        date: G, dateNote: GNOTE, kind: 'opinion', title: 'Express your opinion on the topic.',
        questionKo: '회사가 급여를 조금 줄이더라도 직원에게 무료 점심을 제공해야 한다고 생각하나요? 구체적인 이유와 예시를 들어 주세요.',
        prompt: 'Should companies provide free lunch for their employees, even if it means slightly lower salaries? Give specific reasons or examples to support your answer.',
        model: 'I think companies should provide free lunch, even if it means slightly lower salaries. First, it saves employees time. When I worked in a busy area, I often waited twenty minutes in line just to buy lunch, so I could not rest before the afternoon. With lunch in the office, people can eat quickly and relax. Second, eating together helps coworkers get to know each other. Of course, a lower salary is not good news for anyone. However, if you think about how much people spend on lunch every month, the difference is probably small. That is why I believe free lunch is a good choice for both companies and employees.',
        keys: [
          '입장: I think companies should provide free lunch, even if ~',
          'First, it saves employees time. + 예시(점심 줄 20분)',
          'Second, eating together helps coworkers get to know each other.',
          '단점 인정: Of course, a lower salary is not good news.',
          '되돌리기: However, the difference is probably small. / That is why I believe ~'
        ],
        tip: 'even if 문항은 뒤에 붙은 단점을 꼭 한 번 인정해야 합니다. "Of course ~ However ~"로 받아 다시 내 입장으로 돌아오세요.'
      }
    ]
  };

  /* ============================================================
     SET H — 「[26년 12월 최신 경향] 모의고사 4회」(8KETusLHIEY) 구성
        확인한 화면: Q1 박물관 폐막 안내 · Q3 서점 사진 · Q5 음식 배달 설문
        · Q8 수족관 일정표 · Q11 식당 서비스 vs 가격  → 같은 유형으로 새로 창작
     ============================================================ */
  const H = '2026.12.11 자료';
  const HNOTE = '유튜브 「[26년 12월 최신 경향] 모의고사 4회」(8KETusLHIEY)의 화면 구성을 참고해 자체 창작 · 실제 기출 문장 아님';
  const SET_H = {
    id: 'setH',
    label: 'SET H',
    title: '26년 12월 경향 · 박물관의 오후',
    blurb: '박물관 폐막 안내 · 도서관 프로그램 · 서점 · 공원 산책 · 음식 배달 설문 · 동물원 일정표 · 식당 서비스',
    tags: ['#폐막 안내', '#도서관 프로그램', '#서점', '#공원', '#음식 배달', '#동물원 일정표', '#서비스 vs 가격'],
    questions: [
      {
        n: 1, part: 1, label: '박물관 특별전 폐막 안내', prep: 45, answer: 45,
        date: H, dateNote: HNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Thank you for visiting the Central Museum. We would like to remind our visitors that the special exhibition on ancient Egypt will close this Sunday. The exhibition has been open for six months, and more than two hundred thousand people have seen it. On Saturday, the museum will stay open until nine in the evening, and the last entry is at eight. Guided tours in English begin at two and four o\u2019clock and are included in the admission price. Photographs are allowed, but please do not use a flash. We hope you enjoy the last week of this exhibition.',
        model: 'Thank you for visiting the Central Museum. We would like to remind our visitors that the special exhibition on ancient Egypt will close this Sunday. The exhibition has been open for six months, and more than two hundred thousand people have seen it. On Saturday, the museum will stay open until nine in the evening, and the last entry is at eight. Guided tours in English begin at two and four o\u2019clock and are included in the admission price. Photographs are allowed, but please do not use a flash. We hope you enjoy the last week of this exhibition.',
        keys: [
          '주제를 앞부분에 분명히: the special exhibition on ancient Egypt will close this Sunday',
          '숫자: six months / two hundred thousand / until nine in the evening / last entry at eight',
          '시간: Guided tours begin at two and four o\u2019clock',
          '규칙: Photographs are allowed, but please do not use a flash.',
          '마지막 문장은 안내하듯 부드럽게'
        ],
        tip: '폐막 안내는 "마감일 → 운영 시간 → 관람 규칙 → 인사" 순서입니다. 큰 숫자(two hundred thousand)에서 끊기지 않게 하세요.'
      },
      {
        n: 2, part: 1, label: '공원 여름 프로그램 안내', prep: 45, answer: 45,
        date: H, dateNote: HNOTE, kind: 'passage', title: 'Read the text aloud.',
        passage: 'Welcome to Riverside Park. Our summer program begins on July 1st and runs through August 30th. Every Wednesday evening, there is a free outdoor concert by the lake, starting at seven. Children can join a nature class on Saturday mornings, where they will learn about plants, insects, and birds. The swimming pool is open from ten to six, and the entrance fee is three dollars for adults. Please remember that bicycles and dogs are not allowed near the concert area. For a full schedule, pick up a brochure at the main gate or check our website.',
        model: 'Welcome to Riverside Park. Our summer program begins on July 1st and runs through August 30th. Every Wednesday evening, there is a free outdoor concert by the lake, starting at seven. Children can join a nature class on Saturday mornings, where they will learn about plants, insects, and birds. The swimming pool is open from ten to six, and the entrance fee is three dollars for adults. Please remember that bicycles and dogs are not allowed near the concert area. For a full schedule, pick up a brochure at the main gate or check our website.',
        keys: [
          '기간: begins on July 1st and runs through August 30th',
          '요일·시간: Every Wednesday evening / starting at seven / Saturday mornings',
          '가격: three dollars for adults',
          '주의 문장은 또렷하게: bicycles and dogs are not allowed',
          '마지막 안내 문장은 가볍게'
        ],
        tip: '공원 프로그램 안내는 요일과 시간이 많습니다. 요일을 먼저, 시간을 뒤에 붙여 리듬을 만드세요.'
      },
      {
        n: 3, part: 2, label: '서점 — 책장을 살펴보는 세 사람', prep: 45, answer: 30,
        date: H, dateNote: HNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/bookstore.jpg',
        imageAlt: '서점 안에서 책장을 살펴보고 책을 고르는 세 사람과 액자 진열',
        model: 'This picture was taken inside a bookstore. On the left side, a woman in a beige coat is standing in front of a tall shelf and looking at a book. In the middle of the picture, an older man in a dark jacket is holding a book and reading the first page. On the right side, another woman is carrying a small bag over her shoulder and walking toward the counter. In the background, I can see framed pictures on the wall and a ladder next to the shelves. The store looks calm and cozy.',
        keys: [
          '장소: inside a bookstore',
          '왼쪽: a woman in a beige coat is looking at a book',
          '가운데: an older man in a dark jacket is reading the first page',
          '오른쪽·배경: a woman carrying a small bag / framed pictures, a ladder',
          '분위기: The store looks calm and cozy.'
        ],
        tip: '세 사람이 나오면 왼쪽 → 가운데 → 오른쪽 순서로 한 사람에 한 문장씩 붙이면 30초가 정확히 찹니다.'
      },
      {
        n: 4, part: 2, label: '공원 — 강아지와 산책하는 사람들', prep: 45, answer: 30,
        date: H, dateNote: HNOTE, kind: 'photo', title: 'Describe the picture in as much detail as you can.',
        image: 'images/park.jpg',
        imageAlt: '공원 산책로에서 강아지와 함께 걷는 사람들과 나무가 늘어선 길',
        model: 'This picture was taken in a park on a sunny day. In the middle of the picture, a woman in a light blue shirt is walking a small brown dog on a leash. Next to her, a man in shorts is walking another dog, which is white and black. Both dogs are pulling slightly ahead. On the left side, there is a wooden bench and a trash can, and tall trees line the path on both sides. In the background, two children are riding bicycles. It looks like a peaceful afternoon in the park.',
        keys: [
          '장소·날씨: in a park on a sunny day',
          '중심 인물: a woman in a light blue shirt is walking a small brown dog',
          '옆 사람: a man in shorts is walking another dog',
          '배경: a wooden bench, tall trees, two children riding bicycles',
          '추측: a peaceful afternoon in the park'
        ],
        tip: '공원 사진은 "날씨 → 사람과 동작 → 사물 → 배경 → 분위기" 순서가 가장 말하기 쉽습니다.'
      },
      {
        n: 5, part: 3, label: '음식 배달 — 최근에 주문한 음식', prep: 3, answer: 15,
        date: H, dateNote: HNOTE, kind: 'audio',
        questionKo: '상황: 배달 음식 회사가 지역 조사를 하고 있습니다. 배달 음식 주문에 대한 전화 인터뷰에 참여했습니다. 최근에 배달로 시킨 음식은 무엇이고, 어땠나요?',
        speak: 'Imagine that a food delivery company is doing research in your area. You have agreed to participate in a telephone interview about ordering food for delivery. What did you order for delivery most recently, and how was it?',
        questionText: 'What did you order for delivery most recently, and how was it?',
        model: 'The last thing I ordered for delivery was fried chicken and a salad. I ordered it last Friday evening, and it arrived in about thirty minutes. The chicken was still hot, and the salad was fresh, so I was satisfied with the order.',
        keys: [
          '음식: fried chicken and a salad',
          '시점·시간: last Friday evening / arrived in about thirty minutes',
          '평가: The chicken was still hot, and the salad was fresh.',
          '한 문장 더: I was satisfied with the order.'
        ],
        tip: '배달 음식 문항은 "무엇 → 언제 → 얼마나 걸렸는지 → 어땠는지" 네 조각이면 15초가 꽉 찹니다.'
      },
      {
        n: 6, part: 3, label: '음식 배달 — 얼마나 자주 시키는지', prep: 3, answer: 15,
        date: H, dateNote: HNOTE, kind: 'audio',
        questionKo: '배달 음식은 얼마나 자주 시키나요?',
        speak: 'How often do you order food for delivery?',
        questionText: 'How often do you order food for delivery?',
        model: 'I order food for delivery about once a week, usually on Friday nights. I am tired after work, so cooking is difficult on that day. I also order more often when the weather is bad.',
        keys: [
          '빈도: about once a week',
          '시점: usually on Friday nights',
          '이유: I am tired after work / cooking is difficult',
          '조건: when the weather is bad'
        ],
        tip: 'How often 질문은 빈도 → 시점 → 이유 순서로 세 문장이면 충분합니다.'
      },
      {
        n: 7, part: 3, label: '음식 배달 — 장단점', prep: 3, answer: 30,
        date: H, dateNote: HNOTE, kind: 'audio',
        questionKo: '배달 음식 주문의 장점과 단점은 무엇인가요?',
        speak: 'What are the advantages and disadvantages of ordering food for delivery?',
        questionText: 'What are the advantages and disadvantages of ordering food for delivery?',
        model: 'There are both advantages and disadvantages to ordering food for delivery. One advantage is that it saves time. For example, on a busy day, I can eat dinner while I keep working at home. On the other hand, one disadvantage is the delivery fee. When I order a small meal, the fee can be almost as much as the food. Also, some dishes are not as good as they are in the restaurant. Overall, I order delivery when I am busy, but I try to cook on other days.',
        keys: [
          '시작: There are both advantages and disadvantages to ~',
          '장점: One advantage is that it saves time. + 예시',
          '단점: On the other hand, one disadvantage is the delivery fee.',
          '세부: the fee can be almost as much as the food',
          '마무리: Overall, I order delivery when I am busy.'
        ],
        tip: '배달비는 가장 말하기 쉬운 단점입니다. "the fee can be almost as much as the food" 를 통째로 익혀 두세요.'
      },
      {
        n: 8, part: 4, label: '동물원 일정표 — 첫 프로그램', prep: 3, answer: 15,
        date: H, dateNote: HNOTE, kind: 'table', tableId: 'setH',
        questionKo: '동물원은 몇 시에 문을 열고, 첫 프로그램은 무엇인가요?',
        speak: 'When does the zoo open, and what is the first program?',
        questionText: 'When does the zoo open, and what is the first program?',
        model: 'The zoo opens at nine in the morning, and the first program is the Penguin Feeding at ten. It takes place in the Polar Zone and it is free. The admission price is twenty dollars for adults and twelve dollars for children.',
        keys: [
          '운영 시간: opens at nine in the morning',
          '첫 프로그램: Penguin Feeding at ten / Polar Zone / free',
          '입장료: twenty dollars for adults / twelve dollars for children',
          '표 위쪽 안내문도 읽기'
        ],
        tip: 'Q8은 표 제목 아래 안내문(운영 시간·입장료)까지 읽으면 정보가 풍부해집니다.'
      },
      {
        n: 9, part: 4, label: '동물원 일정표 — 두 번 열리는 프로그램', prep: 3, answer: 15,
        date: H, dateNote: HNOTE, kind: 'table', tableId: 'setH',
        questionKo: '돌고래 쇼는 하루에 한 번만 하나요?',
        speak: 'Is the dolphin show only once a day?',
        questionText: 'Is the dolphin show only once a day?',
        model: 'No, it is held twice. The first dolphin show is at one in the afternoon, and the second one is at four. Both shows take place in the Ocean Theater, and both are free. I recommend arriving early, because the seats fill up quickly.',
        keys: [
          '전제 정정: No, it is held twice.',
          '두 시간: at one in the afternoon / at four',
          '장소·비용: in the Ocean Theater / both are free',
          '추가 조언: arriving early, because the seats fill up quickly'
        ],
        tip: '9번은 "틀린 전제"를 정정하는 문항입니다. No로 시작해 두 항목을 대칭으로 말하세요.'
      },
      {
        n: 10, part: 4, label: '동물원 일정표 — 오후 먹이 주기 두 개', prep: 3, answer: 30,
        date: H, dateNote: HNOTE, kind: 'table', tableId: 'setH',
        questionKo: '오후에 먹이 주기 프로그램이 두 개 있다고 들었어요. 자세히 알려 주시겠어요?',
        speak: 'I heard there are two feeding programs in the afternoon. Could you tell me about them in detail?',
        questionText: 'I heard there are two feeding programs in the afternoon. Could you tell me about them in detail?',
        model: 'Yes, there are two. The first one is the Shark Feeding at two thirty in the Deep Sea Tunnel. The second one is the Night Lights Tour at five thirty in the Main Lobby, and it costs ten dollars per person. Both are popular, so I recommend going to the tunnel first.',
        keys: [
          '개수 먼저: Yes, there are two.',
          'First: Shark Feeding / two thirty / Deep Sea Tunnel',
          'Second: Night Lights Tour / five thirty / Main Lobby / ten dollars per person',
          '마무리 조언: I recommend going to the tunnel first.'
        ],
        tip: 'Q10은 표에서 오후 항목 두 개를 골라 시간·장소·비용을 같은 순서로 말하면 정확합니다.'
      },
      {
        n: 11, part: 5, label: '의견 — 식당의 성공, 가격 vs 서비스', prep: 45, answer: 60,
        date: H, dateNote: HNOTE, kind: 'opinion', title: 'Express your opinion on the topic.',
        questionKo: '식당이 성공하려면 낮은 가격보다 좋은 서비스가 더 중요하다는 주장에 동의하나요? 구체적인 이유와 예시를 들어 주세요.',
        prompt: 'Do you agree or disagree with the following statement? For a restaurant to be successful, good service is more important than low prices. Give specific reasons and examples to support your opinion.',
        model: 'I agree that good service is more important than low prices for a restaurant. I have two reasons. First, people remember how they were treated. For example, there is a small restaurant near my office that is more expensive than others, but the owner always remembers my order and asks about my day. My coworkers and I go there almost every week. Second, good service makes people come back even when prices go up. Customers accept a small price increase if they feel welcome. For these reasons, I think service is the most important part of a restaurant.',
        keys: [
          '의견 먼저: I agree that good service is more important than low prices.',
          'First, people remember how they were treated.',
          '예시: a small restaurant near my office where the owner remembers my order',
          'Second, good service makes people come back even when prices go up.',
          '결론: For these reasons, I think service is the most important part of a restaurant.'
        ],
        tip: '음식점·서비스 주제는 "기억·재방문" 두 가지 이유가 가장 설득력 있습니다. 실제로 다녔던 가게를 예시로 쓰세요.'
      }
    ]
  };

  window.EXTRA_SETS = [SET_D, SET_E, SET_F, SET_G, SET_H];
  if (Array.isArray(window.EXAM_SETS)) window.EXAM_SETS.push(SET_D, SET_E, SET_F, SET_G, SET_H);
})();
