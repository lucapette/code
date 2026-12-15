package finder

import "testing"

func TestCommonsLicense(t *testing.T) {
	tests := []struct {
		input   string
		want    string
		wantOK  bool
		comment string
	}{
		{"CC0", "CC0", true, ""},
		{"CC0 1.0", "CC0", true, ""},
		{"Public domain", "Public domain", true, ""},
		{"PD-USGov", "Public domain", true, ""},
		{"pd", "Public domain", true, ""},
		{"CC BY-SA 4.0", "", false, "attribution licences are out"},
		{"CC BY 4.0", "", false, ""},
		{"No known copyright restrictions", "", false, "not a licence mark"},
		{"", "", false, ""},
	}

	for _, test := range tests {
		got, ok := commonsLicense(test.input)
		if ok != test.wantOK || got != test.want {
			t.Errorf(
				"commonsLicense(%q) = %q, %v; want %q, %v",
				test.input,
				got,
				ok,
				test.want,
				test.wantOK,
			)
		}
	}
}

func TestCommonsTitle(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"File:Berlin U-Bahn.jpg", "Berlin U-Bahn"},
		{"File:Kungsträdgården_Metro_station_May_2014_02.jpg", "Kungsträdgården Metro station May 2014 02"},
		{"File:Mr. Smith.png", "Mr. Smith"},
		{"File:No extension", "No extension"},
	}

	for _, test := range tests {
		if got := commonsTitle(test.input); got != test.want {
			t.Errorf("commonsTitle(%q) = %q, want %q", test.input, got, test.want)
		}
	}
}

func TestStripHTML(t *testing.T) {
	input := `<a href="//commons.wikimedia.org/wiki/User:Foo">Foo &amp; Bar</a>`
	want := " Foo & Bar "
	if got := stripHTML(input); got != want {
		t.Errorf("stripHTML(%q) = %q, want %q", input, got, want)
	}
}

func TestCleanURL(t *testing.T) {
	input := "https://upload.wikimedia.org/a.jpg?utm_source=commons.wikimedia.org"
	want := "https://upload.wikimedia.org/a.jpg"
	if got := cleanURL(input); got != want {
		t.Errorf("cleanURL(%q) = %q, want %q", input, got, want)
	}
}
