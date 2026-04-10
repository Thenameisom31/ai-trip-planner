import React, { useState, useEffect } from 'react';
import { 
  Plane, 
  MapPin, 
  Calendar, 
  Users, 
  Wallet, 
  Sparkles, 
  Save, 
  Trash2, 
  LogOut, 
  ChevronRight, 
  Sun, 
  Cloud, 
  Moon, 
  Info,
  History,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type } from "@google/genai";
import { 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged, 
  signOut, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  onSnapshot, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { cn } from './lib/utils';

// Types
interface ItinerarySlot {
  activity: string;
  place: string;
  cost: string;
}

interface ItineraryDay {
  day: number;
  theme: string;
  morning: ItinerarySlot;
  afternoon: ItinerarySlot;
  evening: ItinerarySlot;
  tip: string;
}

interface TripItinerary {
  destination: string;
  total_days: number;
  best_tip: string;
  estimated_total_cost: string;
  best_time_to_visit: string;
  itinerary: ItineraryDay[];
}

interface SavedTrip {
  id: string;
  destination: string;
  days: number;
  budget: string;
  travellers: string;
  month: string;
  interests: string[];
  itinerary: TripItinerary;
  createdAt: any;
}

const INTEREST_OPTIONS = [
  'Culture', 'Food', 'Adventure', 'Nature', 'Shopping', 
  'History', 'Nightlife', 'Wellness', 'Photography'
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'plan' | 'trips'>('plan');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedItinerary, setGeneratedItinerary] = useState<TripItinerary | null>(null);
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>([]);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);
  const [viewingTrip, setViewingTrip] = useState<SavedTrip | null>(null);

  // Auth State
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    destination: '',
    days: '3',
    budget: 'Mid-range',
    travellers: 'Solo',
    month: 'January',
    interests: [] as string[],
    specialRequests: ''
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedTrips([]);
      return;
    }

    const q = query(
      collection(db, `users/${user.uid}/trips`),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const trips = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as SavedTrip[];
      setSavedTrips(trips);
    }, (error) => {
      console.error("Firestore Error:", error);
      showToast("Failed to load trips", "error");
    });

    return () => unsubscribe();
  }, [user]);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast("Please enter both email and password", "error");
      return;
    }

    setAuthLoading(true);
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email, password);
        showToast("Account created successfully!", "success");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        showToast("Logged in successfully!", "success");
      }
    } catch (error: any) {
      console.error("Auth Error:", error);
      if (isSignUp && error.code === 'auth/email-already-in-use') {
        showToast("User already exists. Please sign in.", "error");
      } else if (!isSignUp && (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential')) {
        showToast("Email or password is incorrect.", "error");
      } else {
        showToast(error.message || "Authentication failed", "error");
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setGeneratedItinerary(null);
      setActiveTab('plan');
    } catch (error) {
      console.error("Logout Error:", error);
    }
  };

  const toggleInterest = (interest: string) => {
    setFormData(prev => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter(i => i !== interest)
        : [...prev.interests, interest]
    }));
  };

  const generateItinerary = async () => {
    if (!formData.destination) {
      showToast("Please enter a destination", "error");
      return;
    }

    setIsGenerating(true);
    setGeneratedItinerary(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `You are an expert travel planner. Create a detailed ${formData.days}-day travel itinerary for:
Destination: ${formData.destination}
Travellers: ${formData.travellers}
Budget: ${formData.budget}
Month: ${formData.month}
Interests: ${formData.interests.join(', ')}
Special requests: ${formData.specialRequests || 'None'}

Respond ONLY in this JSON format, no markdown:
{
  "destination": "string",
  "total_days": number,
  "best_tip": "string",
  "estimated_total_cost": "string",
  "best_time_to_visit": "string",
  "itinerary": [
    {
      "day": number,
      "theme": "string",
      "morning": { "activity": "string", "place": "string", "cost": "string" },
      "afternoon": { "activity": "string", "place": "string", "cost": "string" },
      "evening": { "activity": "string", "place": "string", "cost": "string" },
      "tip": "string"
    }
  ]
}`;

      const response = await ai.models.generateContent({
        model: "gemini-1.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const result = JSON.parse(response.text);
      setGeneratedItinerary(result);
      showToast("Itinerary generated!", "success");
    } catch (error) {
      console.error("Generation Error:", error);
      showToast("Failed to generate itinerary. Please try again.", "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const saveTrip = async () => {
    if (!user || !generatedItinerary) return;

    try {
      await addDoc(collection(db, `users/${user.uid}/trips`), {
        destination: formData.destination,
        days: parseInt(formData.days),
        budget: formData.budget,
        travellers: formData.travellers,
        month: formData.month,
        interests: formData.interests,
        itinerary: generatedItinerary,
        userId: user.uid,
        createdAt: serverTimestamp()
      });
      showToast("Trip saved to your collection!", "success");
      setGeneratedItinerary(null);
      setActiveTab('trips');
    } catch (error) {
      console.error("Save Error:", error);
      showToast("Failed to save trip", "error");
    }
  };

  const deleteTrip = async (tripId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/trips`, tripId));
      showToast("Trip deleted", "success");
      if (viewingTrip?.id === tripId) setViewingTrip(null);
    } catch (error) {
      console.error("Delete Error:", error);
      showToast("Failed to delete trip", "error");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-blue-600 to-blue-800 text-white">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center w-full max-w-md"
        >
          <div className="bg-white p-4 rounded-3xl inline-block mb-6 shadow-xl">
            <Plane className="w-12 h-12 text-primary" />
          </div>
          <h1 className="text-4xl font-bold mb-4 font-display">AI Travel Planner</h1>
          <p className="text-blue-100 mb-8 text-lg">
            {isSignUp ? "Create an account to start planning." : "Sign in to your personal travel concierge."}
          </p>
          
          <form onSubmit={handleAuth} className="bg-white p-8 rounded-3xl shadow-2xl text-gray-900 space-y-4">
            <div className="text-left">
              <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
              <input 
                type="email" 
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                placeholder="name@example.com"
              />
            </div>
            <div className="text-left">
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <input 
                type="password" 
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                placeholder="••••••••"
              />
            </div>
            
            <button 
              type="submit"
              disabled={authLoading}
              className="w-full bg-primary text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-lg disabled:opacity-50"
            >
              {authLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (isSignUp ? "Create Account" : "Sign In")}
              {!authLoading && <ChevronRight className="w-5 h-5" />}
            </button>

            <p className="text-sm text-gray-500 mt-4">
              {isSignUp ? "Already have an account?" : "Don't have an account?"}{" "}
              <button 
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-primary font-bold hover:underline"
              >
                {isSignUp ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Navbar */}
      <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 px-4 py-3 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary font-bold text-xl font-display">
            <Plane className="w-6 h-6" />
            <span>AI Travel Planner</span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 mr-4">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                {user.email?.charAt(0).toUpperCase()}
              </div>
              <span className="text-sm font-medium text-gray-700">{user.email}</span>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </nav>

      {/* Tabs */}
      <div className="max-w-6xl mx-auto px-4 mt-8">
        <div className="flex bg-gray-200 p-1 rounded-xl w-fit mb-8">
          <button 
            onClick={() => setActiveTab('plan')}
            className={cn(
              "px-6 py-2 rounded-lg font-medium transition-all flex items-center gap-2",
              activeTab === 'plan' ? "bg-white text-primary shadow-sm" : "text-gray-600 hover:text-gray-900"
            )}
          >
            <Plus className="w-4 h-4" />
            Plan Trip
          </button>
          <button 
            onClick={() => setActiveTab('trips')}
            className={cn(
              "px-6 py-2 rounded-lg font-medium transition-all flex items-center gap-2",
              activeTab === 'trips' ? "bg-white text-primary shadow-sm" : "text-gray-600 hover:text-gray-900"
            )}
          >
            <History className="w-4 h-4" />
            My Trips
          </button>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'plan' ? (
            <motion.div 
              key="plan"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="grid lg:grid-cols-2 gap-8"
            >
              {/* Form Section */}
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                  <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                    <Sparkles className="w-6 h-6 text-yellow-500" />
                    Create New Itinerary
                  </h2>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Where to?</label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                        <input 
                          type="text" 
                          placeholder="e.g. Paris, Tokyo, Bali..."
                          value={formData.destination}
                          onChange={(e) => setFormData({...formData, destination: e.target.value})}
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">How many days?</label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                          <select 
                            value={formData.days}
                            onChange={(e) => setFormData({...formData, days: e.target.value})}
                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-white"
                          >
                            {[2, 3, 4, 5, 7, 10, 14].map(d => <option key={d} value={d}>{d} Days</option>)}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Budget</label>
                        <div className="relative">
                          <Wallet className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                          <select 
                            value={formData.budget}
                            onChange={(e) => setFormData({...formData, budget: e.target.value})}
                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-white"
                          >
                            <option value="Budget">Budget</option>
                            <option value="Mid-range">Mid-range</option>
                            <option value="Luxury">Luxury</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Travellers</label>
                        <div className="relative">
                          <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                          <select 
                            value={formData.travellers}
                            onChange={(e) => setFormData({...formData, travellers: e.target.value})}
                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-white"
                          >
                            <option value="Solo">Solo</option>
                            <option value="Couple">Couple</option>
                            <option value="Family">Family</option>
                            <option value="Group">Group</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                          <select 
                            value={formData.month}
                            onChange={(e) => setFormData({...formData, month: e.target.value})}
                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none bg-white"
                          >
                            {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map(m => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Interests</label>
                      <div className="flex flex-wrap gap-2">
                        {INTEREST_OPTIONS.map(interest => (
                          <button
                            key={interest}
                            onClick={() => toggleInterest(interest)}
                            className={cn(
                              "px-4 py-2 rounded-full text-sm font-medium transition-all border",
                              formData.interests.includes(interest)
                                ? "bg-primary text-white border-primary shadow-md"
                                : "bg-white text-gray-600 border-gray-200 hover:border-primary/50"
                            )}
                          >
                            {interest}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Special Requests (Optional)</label>
                      <textarea 
                        placeholder="e.g. Vegetarian food, wheelchair accessible, focus on photography..."
                        value={formData.specialRequests}
                        onChange={(e) => setFormData({...formData, specialRequests: e.target.value})}
                        rows={3}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none"
                      />
                    </div>

                    <button 
                      onClick={generateItinerary}
                      disabled={isGenerating}
                      className="w-full bg-primary text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed mt-4"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Generating Your Dream Trip...
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5" />
                          Generate Itinerary
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Result Section */}
              <div className="space-y-6">
                {isGenerating ? (
                  <div className="bg-white p-12 rounded-3xl shadow-sm border border-gray-100 flex flex-col items-center justify-center text-center">
                    <div className="relative w-24 h-24 mb-6">
                      <motion.div 
                        animate={{ rotate: 360 }}
                        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-0 border-4 border-primary/20 border-t-primary rounded-full"
                      />
                      <Plane className="absolute inset-0 m-auto w-10 h-10 text-primary animate-pulse" />
                    </div>
                    <h3 className="text-xl font-bold mb-2">Crafting your adventure...</h3>
                    <p className="text-gray-500">Our AI is finding the best spots and experiences for you.</p>
                  </div>
                ) : generatedItinerary ? (
                  <div className="space-y-6">
                    <div className="bg-white p-6 rounded-3xl shadow-md border border-gray-100 fade-in">
                      <div className="flex items-center justify-between mb-6">
                        <h2 className="text-2xl font-bold text-gray-900">{generatedItinerary.destination}</h2>
                        <button 
                          onClick={saveTrip}
                          className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded-full text-sm font-bold hover:bg-green-700 transition-all shadow-md"
                        >
                          <Save className="w-4 h-4" />
                          Save Trip
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-4 mb-6">
                        <div className="bg-blue-50 p-3 rounded-2xl text-center">
                          <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider mb-1">Duration</p>
                          <p className="font-bold text-gray-900">{generatedItinerary.total_days} Days</p>
                        </div>
                        <div className="bg-green-50 p-3 rounded-2xl text-center">
                          <p className="text-xs text-green-600 font-semibold uppercase tracking-wider mb-1">Est. Cost</p>
                          <p className="font-bold text-gray-900">{generatedItinerary.estimated_total_cost}</p>
                        </div>
                        <div className="bg-purple-50 p-3 rounded-2xl text-center">
                          <p className="text-xs text-purple-600 font-semibold uppercase tracking-wider mb-1">Best Time</p>
                          <p className="font-bold text-gray-900">{generatedItinerary.best_time_to_visit}</p>
                        </div>
                      </div>

                      <div className="bg-yellow-50 border border-yellow-100 p-4 rounded-2xl mb-8 flex gap-3">
                        <Info className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-yellow-800">Trip Pro Tip</p>
                          <p className="text-sm text-yellow-700">{generatedItinerary.best_tip}</p>
                        </div>
                      </div>

                      <div className="space-y-8">
                        {generatedItinerary.itinerary.map((day) => (
                          <div key={day.day} className="relative pl-8 border-l-2 border-gray-100 last:border-0 pb-8 last:pb-0">
                            <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-primary border-4 border-white shadow-sm" />
                            <h3 className="text-lg font-bold mb-4 flex items-center gap-3">
                              <span className="bg-primary text-white w-8 h-8 rounded-lg flex items-center justify-center text-sm">D{day.day}</span>
                              {day.theme}
                            </h3>
                            
                            <div className="space-y-4">
                              <SlotCard icon={<Sun className="w-4 h-4 text-orange-500" />} label="Morning" slot={day.morning} />
                              <SlotCard icon={<Cloud className="w-4 h-4 text-blue-500" />} label="Afternoon" slot={day.afternoon} />
                              <SlotCard icon={<Moon className="w-4 h-4 text-indigo-500" />} label="Evening" slot={day.evening} />
                            </div>

                            <div className="mt-4 bg-gray-50 p-3 rounded-xl text-sm italic text-gray-600 border border-gray-100">
                              <span className="font-bold text-gray-900 not-italic mr-2">Tip:</span>
                              {day.tip}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white p-12 rounded-3xl shadow-sm border border-gray-100 flex flex-col items-center justify-center text-center opacity-60">
                    <div className="bg-gray-100 p-6 rounded-full mb-6">
                      <Plane className="w-12 h-12 text-gray-400" />
                    </div>
                    <h3 className="text-xl font-bold mb-2">Your itinerary will appear here</h3>
                    <p className="text-gray-500">Fill in the form and click generate to start your journey.</p>
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="trips"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              {savedTrips.length === 0 ? (
                <div className="bg-white p-16 rounded-3xl shadow-sm border border-gray-100 flex flex-col items-center justify-center text-center">
                  <div className="bg-gray-100 p-8 rounded-full mb-6">
                    <History className="w-16 h-16 text-gray-300" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2">No saved trips yet</h3>
                  <p className="text-gray-500 mb-8 max-w-sm">Start planning your next adventure and save it to see it here!</p>
                  <button 
                    onClick={() => setActiveTab('plan')}
                    className="bg-primary text-white px-8 py-3 rounded-full font-bold hover:bg-blue-700 transition-all shadow-lg"
                  >
                    Plan a Trip Now
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {savedTrips.map((trip) => (
                    <div key={trip.id} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-all group">
                      <div className="h-32 bg-gradient-to-br from-blue-500 to-blue-700 p-6 flex flex-col justify-end relative">
                        <div className="absolute top-4 right-4">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteTrip(trip.id);
                            }}
                            className="p-2 bg-white/20 hover:bg-red-500 text-white rounded-full transition-all backdrop-blur-sm"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <h3 className="text-xl font-bold text-white mb-1">{trip.destination}</h3>
                        <p className="text-blue-100 text-sm flex items-center gap-2">
                          <Calendar className="w-3 h-3" />
                          {trip.days} Days • {trip.budget}
                        </p>
                      </div>
                      <div className="p-6">
                        <div className="flex flex-wrap gap-2 mb-6">
                          {trip.interests.slice(0, 3).map(i => (
                            <span key={i} className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-lg font-medium">
                              {i}
                            </span>
                          ))}
                          {trip.interests.length > 3 && (
                            <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-lg font-medium">
                              +{trip.interests.length - 3} more
                            </span>
                          )}
                        </div>
                        <button 
                          onClick={() => setViewingTrip(trip)}
                          className="w-full py-3 rounded-xl border-2 border-primary text-primary font-bold hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2"
                        >
                          View Itinerary
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Viewing Trip Modal */}
      <AnimatePresence>
        {viewingTrip && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewingTrip(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white w-full max-w-4xl max-height-[90vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">{viewingTrip.destination}</h2>
                  <p className="text-gray-500 text-sm">{viewingTrip.days} Days • {viewingTrip.budget} • {viewingTrip.travellers}</p>
                </div>
                <button 
                  onClick={() => setViewingTrip(null)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <Plus className="w-6 h-6 rotate-45 text-gray-400" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto flex-1">
                <div className="grid grid-cols-3 gap-4 mb-8">
                  <div className="bg-blue-50 p-3 rounded-2xl text-center">
                    <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider mb-1">Cost Est.</p>
                    <p className="font-bold text-gray-900">{viewingTrip.itinerary.estimated_total_cost}</p>
                  </div>
                  <div className="bg-purple-50 p-3 rounded-2xl text-center">
                    <p className="text-xs text-purple-600 font-semibold uppercase tracking-wider mb-1">Best Time</p>
                    <p className="font-bold text-gray-900">{viewingTrip.itinerary.best_time_to_visit}</p>
                  </div>
                  <div className="bg-yellow-50 p-3 rounded-2xl text-center">
                    <p className="text-xs text-yellow-600 font-semibold uppercase tracking-wider mb-1">Month</p>
                    <p className="font-bold text-gray-900">{viewingTrip.month}</p>
                  </div>
                </div>

                <div className="bg-yellow-50 border border-yellow-100 p-4 rounded-2xl mb-8 flex gap-3">
                  <Info className="w-5 h-5 text-yellow-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-yellow-800">Trip Pro Tip</p>
                    <p className="text-sm text-yellow-700">{viewingTrip.itinerary.best_tip}</p>
                  </div>
                </div>

                <div className="space-y-8">
                  {viewingTrip.itinerary.itinerary.map((day) => (
                    <div key={day.day} className="relative pl-8 border-l-2 border-gray-100 last:border-0 pb-8 last:pb-0">
                      <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-primary border-4 border-white shadow-sm" />
                      <h3 className="text-lg font-bold mb-4 flex items-center gap-3">
                        <span className="bg-primary text-white w-8 h-8 rounded-lg flex items-center justify-center text-sm">D{day.day}</span>
                        {day.theme}
                      </h3>
                      
                      <div className="space-y-4">
                        <SlotCard icon={<Sun className="w-4 h-4 text-orange-500" />} label="Morning" slot={day.morning} />
                        <SlotCard icon={<Cloud className="w-4 h-4 text-blue-500" />} label="Afternoon" slot={day.afternoon} />
                        <SlotCard icon={<Moon className="w-4 h-4 text-indigo-500" />} label="Evening" slot={day.evening} />
                      </div>

                      <div className="mt-4 bg-gray-50 p-3 rounded-xl text-sm italic text-gray-600 border border-gray-100">
                        <span className="font-bold text-gray-900 not-italic mr-2">Tip:</span>
                        {day.tip}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200]"
          >
            <div className={cn(
              "px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 text-white font-medium",
              toast.type === 'success' ? "bg-green-600" : "bg-red-600"
            )}>
              {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              {toast.message}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SlotCard({ icon, label, slot }: { icon: React.ReactNode, label: string, slot: ItinerarySlot }) {
  return (
    <div className="flex gap-4 group">
      <div className="flex flex-col items-center shrink-0">
        <div className="p-2 rounded-full bg-gray-100 group-hover:bg-white group-hover:shadow-sm transition-all">
          {icon}
        </div>
        <div className="w-px h-full bg-gray-100 mt-2" />
      </div>
      <div className="flex-1 pb-4">
        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">{label}</p>
        <div className="bg-white p-4 rounded-2xl border border-gray-100 group-hover:border-primary/20 group-hover:shadow-sm transition-all">
          <p className="font-bold text-gray-900 mb-1">{slot.activity}</p>
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {slot.place}
            </span>
            <span className="text-primary font-semibold">{slot.cost}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
