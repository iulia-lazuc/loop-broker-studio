import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL!
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
})

async function main() {
  const { data, error } = await supabase.auth.admin.createUser({
    email: 'iulia.hamos@gmail.com',
    email_confirm: true,
    user_metadata: { role: 'broker' }
  })
  
  if (error) {
    console.error('Error:', error)
    process.exit(1)
  }
  
  console.log('User created:', JSON.stringify(data, null, 2))
}

main()
