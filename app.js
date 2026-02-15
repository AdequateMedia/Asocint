// ============================================
// Supabase Initialization
// ============================================
const SUPABASE_URL = 'https://capmukbrpwcqvmbqgzvt.supabase.co' // Replace with your project URL
const SUPABASE_ANON_KEY = '=sb_publishable_NLCJOj0D2fgJipTRcNjT6A_pcBIj_1Q' // Replace with your anon key

const { createClient } = supabase
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// ============================================
// Auth Helpers
// ============================================
async function getUser() {
  const { data: { user } } = await supabaseClient.auth.getUser()
  return user
}

async function getProfile() {
  const user = await getUser()
  if (!user) return null
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single()
  return profile
}

async function requireAuth(role = null) {
  const user = await getUser()
  if (!user) {
    window.location.href = 'login.html'
    return null
  }
  if (role) {
    const profile = await getProfile()
    if (!profile || profile.role !== role) {
      // Redirect to appropriate dashboard
      if (profile?.role === 'admin') window.location.href = 'admin.html'
      else if (profile?.role === 'student') window.location.href = 'student.html'
      else window.location.href = 'index.html'
      return null
    }
    return { user, profile }
  }
  return { user, profile: await getProfile() }
}

// ============================================
// Dashboard Common Functions
// ============================================
async function loadHeader() {
  const profile = await getProfile()
  const header = document.querySelector('.header-content')
  if (header) {
    const welcome = document.createElement('span')
    welcome.textContent = `Welcome, ${profile?.full_name || 'User'}`
    const logoutBtn = document.createElement('button')
    logoutBtn.className = 'logout-btn'
    logoutBtn.textContent = 'Logout'
    logoutBtn.onclick = async () => {
      await supabaseClient.auth.signOut()
      window.location.href = 'index.html'
    }
    header.appendChild(welcome)
    header.appendChild(logoutBtn)
  }
}

// ============================================
// Student Dashboard Functions
// ============================================
async function loadStudentDashboard() {
  const auth = await requireAuth('student')
  if (!auth) return

  await loadHeader()

  // Load enrolled courses
  const { data: enrollments } = await supabaseClient
    .from('enrollments')
    .select('course_id, courses(*)')
    .eq('student_id', auth.user.id)

  const courses = enrollments?.map(e => e.courses) || []
  const container = document.getElementById('courses-container')
  if (container) {
    if (courses.length === 0) {
      container.innerHTML = '<p>You are not enrolled in any courses yet.</p>'
    } else {
      container.innerHTML = courses.map(course => `
        <div class="card">
          <h3>${course.title}</h3>
          <p>${course.description || ''}</p>
          <p><strong>Instructor:</strong> ${course.instructor || 'TBA'}</p>
          <a href="student-course.html?id=${course.id}" class="btn-small">View Materials</a>
        </div>
      `).join('')
    }
  }
}

// ============================================
// Admin Dashboard Functions
// ============================================
async function loadAdminDashboard() {
  const auth = await requireAuth('admin')
  if (!auth) return

  await loadHeader()

  // Load stats
  const { count: studentsCount } = await supabaseClient
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('role', 'student')

  const { count: coursesCount } = await supabaseClient
    .from('courses')
    .select('*', { count: 'exact', head: true })

  const statsContainer = document.getElementById('stats-container')
  if (statsContainer) {
    statsContainer.innerHTML = `
      <div class="card">
        <h3>Total Students</h3>
        <p style="font-size: 2rem; font-weight: bold;">${studentsCount || 0}</p>
      </div>
      <div class="card">
        <h3>Total Courses</h3>
        <p style="font-size: 2rem; font-weight: bold;">${coursesCount || 0}</p>
      </div>
    `
  }
}

// ============================================
// Login Form Handler
// ============================================
async function handleLogin(event) {
  event.preventDefault()
  const email = document.getElementById('email').value
  const password = document.getElementById('password').value
  const errorEl = document.getElementById('error')

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password })

  if (error) {
    errorEl.textContent = error.message
  } else {
    // Redirect based on role
    const profile = await getProfile()
    if (profile?.role === 'admin') window.location.href = 'admin.html'
    else window.location.href = 'student.html'
  }
}

// ============================================
// Signup Form Handler
// ============================================
async function handleSignup(event) {
  event.preventDefault()
  const fullName = document.getElementById('fullName').value
  const email = document.getElementById('email').value
  const password = document.getElementById('password').value
  const errorEl = document.getElementById('error')

  const { error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName }
    }
  })

  if (error) {
    errorEl.textContent = error.message
  } else {
    alert('Signup successful! Please check your email for confirmation.')
    window.location.href = 'login.html'
  }
}

// ============================================
// Course Materials Page (student-course.html)
// ============================================
async function loadCourseMaterials() {
  const auth = await requireAuth('student')
  if (!auth) return

  const urlParams = new URLSearchParams(window.location.search)
  const courseId = urlParams.get('id')
  if (!courseId) {
    window.location.href = 'student.html'
    return
  }

  // Verify enrollment
  const { data: enrollment } = await supabaseClient
    .from('enrollments')
    .select('*')
    .eq('student_id', auth.user.id)
    .eq('course_id', courseId)
    .single()

  if (!enrollment) {
    alert('You are not enrolled in this course.')
    window.location.href = 'student.html'
    return
  }

  // Fetch course details
  const { data: course } = await supabaseClient
    .from('courses')
    .select('*')
    .eq('id', courseId)
    .single()

  // Fetch materials
  const { data: materials } = await supabaseClient
    .from('materials')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: false })

  document.getElementById('course-title').textContent = course?.title || 'Course'
  document.getElementById('course-description').textContent = course?.description || ''

  const materialsList = document.getElementById('materials-list')
  if (materials && materials.length > 0) {
    materialsList.innerHTML = materials.map(m => `
      <li>
        <a href="${m.file_url}" target="_blank">${m.title}</a>
        ${m.description ? `<p>${m.description}</p>` : ''}
      </li>
    `).join('')
  } else {
    materialsList.innerHTML = '<p>No materials available yet.</p>'
  }
}

// ============================================
// Admin: Load courses for management (example)
// ============================================
async function loadAdminCourses() {
  const auth = await requireAuth('admin')
  if (!auth) return

  const { data: courses } = await supabaseClient
    .from('courses')
    .select('*')
    .order('created_at', { ascending: false })

  const container = document.getElementById('admin-courses')
  if (container) {
    container.innerHTML = courses.map(c => `
      <div class="card">
        <h3>${c.title}</h3>
        <p>${c.description || ''}</p>
        <p><strong>Instructor:</strong> ${c.instructor || 'TBA'}</p>
        <div style="margin-top: 10px;">
          <button class="btn-small" onclick="editCourse('${c.id}')">Edit</button>
          <button class="btn-small" style="background: #e53e3e;" onclick="deleteCourse('${c.id}')">Delete</button>
        </div>
      </div>
    `).join('')
  }
}

// Stub functions for course management (to be implemented)
window.editCourse = (id) => alert('Edit course ' + id)
window.deleteCourse = async (id) => {
  if (confirm('Are you sure?')) {
    await supabaseClient.from('courses').delete().eq('id', id)
    loadAdminCourses() // reload
  }
}

