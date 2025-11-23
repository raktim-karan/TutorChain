/// A small library implementing a simple in-memory Tutor Registry.
///
/// This is framework-agnostic Rust code suitable for unit testing and
/// can later be adapted into a WASM smart-contract by adding the
/// appropriate crate dependencies (for example `near-sdk`, `ink!`, or
/// `cosmwasm`). For now it keeps logic plain so `cargo test` works out
/// of the box.

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Tutor {
    pub id: u64,
    pub name: String,
    pub qualifications: Vec<String>,
}

impl Tutor {
    pub fn new(id: u64, name: impl Into<String>, qualifications: Vec<String>) -> Self {
        Self { id, name: name.into(), qualifications }
    }
}

/// Simple in-memory registry. Uses a vector to keep insertion order.
pub struct TutorRegistry {
    tutors: Vec<Tutor>,
    next_id: u64,
}

impl TutorRegistry {
    /// Create an empty registry
    pub fn new() -> Self {
        Self { tutors: Vec::new(), next_id: 1 }
    }

    /// Register a new tutor. Returns the assigned tutor id.
    pub fn register(&mut self, name: impl Into<String>, qualifications: Vec<String>) -> u64 {
        let id = self.next_id;
        self.next_id = self.next_id.saturating_add(1);
        let tutor = Tutor::new(id, name, qualifications);
        self.tutors.push(tutor);
        id
    }

    /// Get a tutor by id
    pub fn get(&self, id: u64) -> Option<&Tutor> {
        self.tutors.iter().find(|t| t.id == id)
    }

    /// Remove a tutor by id. Returns true if removed.
    pub fn remove(&mut self, id: u64) -> bool {
        if let Some(pos) = self.tutors.iter().position(|t| t.id == id) {
            self.tutors.swap_remove(pos);
            true
        } else {
            false
        }
    }

    /// Total number of registered tutors
    pub fn total(&self) -> usize {
        self.tutors.len()
    }

    /// List all tutors in insertion order
    pub fn list(&self) -> &[Tutor] {
        &self.tutors
    }

    /// Find the first tutor with exact name match
    pub fn find_by_name(&self, name: &str) -> Option<&Tutor> {
        self.tutors.iter().find(|t| t.name == name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn register_and_get_tutor() {
        let mut reg = TutorRegistry::new();
        let id = reg.register("Alice", vec!["MSc Computer Science".to_string()]);
        assert_eq!(reg.total(), 1);
        let t = reg.get(id).expect("tutor should exist");
        assert_eq!(t.name, "Alice");
        assert_eq!(t.qualifications.len(), 1);
    }

    #[test]
    fn list_and_find() {
        let mut reg = TutorRegistry::new();
        reg.register("Bob", vec![]);
        reg.register("Carol", vec!["PhD".to_string()]);
        assert_eq!(reg.total(), 2);
        let list = reg.list();
        assert_eq!(list[0].name, "Bob");
        assert_eq!(list[1].name, "Carol");
        let c = reg.find_by_name("Carol").expect("Carol should be found");
        assert_eq!(c.qualifications[0], "PhD");
    }

    #[test]
    fn remove_tutor() {
        let mut reg = TutorRegistry::new();
        let id1 = reg.register("Dave", vec![]);
        let id2 = reg.register("Eve", vec![]);
        assert!(reg.remove(id1));
        assert_eq!(reg.total(), 1);
        assert!(reg.get(id1).is_none());
        assert!(reg.get(id2).is_some());
        // removing again returns false
        assert!(!reg.remove(id1));
    }

    #[test]
    fn id_incrementing() {
        let mut reg = TutorRegistry::new();
        let a = reg.register("A", vec![]);
        let b = reg.register("B", vec![]);
        assert!(b > a);
    }
}
